---
date: 2026-12-26T21:09:23+01:00
researcher: Claude (Opus 5.5)
git_commit: 897077a
branch: master
repository: lexio
topic: "Test plan Phase 1 — SQL data contract: ground risks #1, #2, #6 against the current code"
tags: [research, testing, supabase, accept_proposal_set, proposal_outcome_stats, ci, vitest]
status: complete
last_updated: 2026-12-26
last_updated_by: Claude (Opus 5.5)
---

# Research: Test plan Phase 1 — SQL data contract

**Date**: 2026-12-26T21:09:23+01:00
**Researcher**: Claude (Opus 5.5)
**Git Commit**: 897077a (working tree has uncommitted tooling changes and `context/foundation/test-plan.md`; none of the cited source files are modified except `src/components/stats/StatsView.astro`)
**Branch**: master
**Repository**: lexio

## Research Question

From `context/foundation/test-plan.md` §3 Phase 1 and §2 Risk Response Guidance: ground the context that a
DB integration + contract suite needs, for

- **#1** set acceptance: the entry point, the transaction boundary, the word-matching rule (case, whitespace)
  and the outcome record shape;
- **#2** migration/contract drift: the migration order, which DB functions the app calls, how `db push` reaches
  production, and whether the generated types prove anything;
- **#6** the quality rate: the aggregation function vs the formula helper, rounding, and empty data;

plus the existing test and CI infrastructure a "required CI step" would plug into. Each answer should say what
is already covered and what is not.

## Summary

- **Set acceptance is one RPC, so it is one transaction.** `POST /api/proposal-sets`
  (`src/pages/api/proposal-sets.ts:28`) validates with `acceptRequestSchema` (`src/lib/ai/outcomes.ts:136`). It then
  classifies each outcome in TypeScript (`toAcceptSetItems`, `outcomes.ts:166`; `classifyOutcome`, `outcomes.ts:65`)
  and makes a single `accept_proposal_set` call (`src/lib/services/flashcards.service.ts:137`).
  - The live SQL definition is `supabase/migrations/20261111184853_manual_outcomes.sql:24-112`.
  - It loops over the items in order. An accepted item goes through `save_flashcard` with the lesson tag; a rejected
    item does not. Every item gets one `proposal_outcomes` row.
  - Errors are raised as exceptions, so a failure rolls back the whole call.
- **Word matching is done by the database.** `word_key = lower(btrim(regexp_replace(word, '\s+', ' ', 'g')))`
  (`20261110221827_flashcard_key_folding.sql:12`). `proposal_outcomes.word_key` uses the same expression
  (`20261110224353_proposal_outcomes.sql:16`).
  - Matching is case-insensitive and folds every whitespace run.
  - A merge keeps the existing card's content and only adds the tag (`key_folding.sql:67-107`, `on conflict do nothing`).
- **The outcome record decides the stats.** It stores
  `(set_id, word, word_key, outcome ∈ 5 values, merged, model, tag_name, source ∈ {lesson, manual}, created_at)`.
  - Rejected items have `merged = false`, and accepted items have `merged = not created` (`manual_outcomes.sql:93-107`).
  - Which word is recorded (the AI original or the edited one) and whether an item counts as unchanged or corrected
    are both decided **in TypeScript before the RPC**, not in SQL.
- **The quality rate is split across two places.** SQL `proposal_outcome_stats()` only groups and counts:
  `(source, model, outcome, recent, n)`, with `recent = created_at >= now() - 30 days`, filtered by `auth.uid()`
  (`20261114223000_outcome_stats_user_filter.sql:5-20`).
  - The PRD formula itself is TypeScript: `qualityRate` (`src/lib/ai/quality-stats.ts:71`) returns
    `(unchanged+corrected)/(unchanged+corrected+wrong)`, or `null` when that denominator is 0.
  - `buildQualityStats` (`quality-stats.ts:102`) takes the rate from `source = 'lesson'` rows only and reports manual
    rows apart.
  - Rounding is done only in the view (`src/components/stats/StatsView.astro:16`, `:23`).
- **DB behaviour today is tested only by `scripts/check-rls.mjs`, not by Vitest.**
  - It is a 1286-line PASS/FAIL script that runs in the CI `smoke` job against a from-zero local Supabase
    (`.github/workflows/ci.yml:45`, `:52-55`).
  - It already covers a 2-accepted/1-rejected set, a merge that keeps the translation, an all-rejected set,
    rollback on a bad item, manual sources, and stats totals equal to the row count.
  - It does **not** cover: one set mixing a new word, an existing word, an edited proposal and all three rejection
    reasons; a duplicate word inside one set; the PRD rate computed from a fixed set of outcomes; or `recent = false`
    rows.
  - The Vitest unit tests for these services use stub clients with no database
    (`context/archive/2026-11-10-flashcard-data-contract/plan.md:160-162`).
- **The "generated types prove the contract" assumption is false for two of the three RPCs in scope.**
  - `proposal_outcome_stats.model` is typed non-null but can be null.
  - `n` (bigint) may arrive as a string.
  - The services work around both with `.overrideTypes<…, {merge:false}>` and local interfaces
    (`src/lib/services/stats.service.ts:20-29`), so the TS compiler no longer checks these shapes.
  - The RPC arguments are typed non-null and nulls are cast (`flashcards.service.ts:138-143`).

## Detailed Findings

### #1 Set acceptance — entry point and transaction boundary

- The route is `POST /api/proposal-sets` (`src/pages/api/proposal-sets.ts:28`). Responses, as reported by the
  sub-agent from that file:
  - 401: no user
  - 415: not JSON
  - 400: body over 400 KB, bad JSON or a schema failure
  - 503: no client
  - 200: `{created, merged, rejected}`
  - 500: `store_failed` on `FlashcardStoreError`
- The schema (`src/lib/ai/outcomes.ts:106-155`):
  - Each item is `{decision: accept|reject_known|reject_wrong|reject_too_easy, original (+cefr), inCollection, final?}`.
  - `final` is required for accept (`:113`).
  - An `inCollection` item cannot be `reject_too_easy` (`:119`).
  - A lesson needs a tag (`:143`).
  - A manual save has exactly 1 item (`:147`), and that item must be accepted (`:152`).
  - In the inspected range `outcomes.ts:100-160` there is **no check against duplicate words inside one request**.
- The transform (`toAcceptSetItems`, `outcomes.ts:166-181`):
  - The stored content is `final` only when `decision === "accept" && !inCollection`; otherwise it is `original`.
  - The outcome is `classifyOutcome(decision, original, content)`.
  - So an accepted `inCollection` item is always classified `accepted_unchanged`, because it is compared with itself.
- Classification (`classifyOutcome`, `outcomes.ts:65-80`): accept gives `accepted_unchanged` when `sameContent` holds
  and `accepted_corrected` otherwise. `sameContent` compares the word, translation and example, plus the meanings in
  order, after whitespace normalisation, case-sensitively (`outcomes.ts:51-58`, comment `:61-63`).
- The service is one `client.rpc("accept_proposal_set", {p_tag_name, p_model, p_items, p_source})` call
  (`flashcards.service.ts:137-153`). It reads `data.at(0)` and maps the `created_count/merged_count/rejected_count`
  columns to `{created, merged, rejected}`.
- The SQL (`manual_outcomes.sql:24-112`, which drops and recreates the 3-argument version from
  `proposal_outcomes.sql:57`):
  - Before the loop it validates the source, the 1–150 item count, exactly 1 item for manual and a non-blank tag for
    lesson (`:46-61`). Inside the loop it validates that each item is an object with a known outcome (`:66-75`).
  - Every failure is `raise exception … errcode 22023`, which aborts the whole statement.
  - `check-rls.mjs:395` already proves that "an unknown outcome after a valid item rolls the whole set back".
  - Each accepted item calls `save_flashcard(..., v_tag_names)` and increments `created_count` or `merged_count` from
    the returned `created` flag (`:77-92`).
  - Each rejected item sets `v_created := true` (so `merged = false`) and increments `rejected_count` (`:93-96`).
  - Each item, of any kind, inserts one outcome row with the normalised `word`, `outcome`, `merged = not v_created`,
    `model`, `tag_name` and `source`. All rows of one call share one `set_id` (`:36`, `:98-107`).
- `security invoker`, `search_path = ''`, granted to `authenticated` only (`:32-33`, `:114-115`).

### #1 Word matching and merge semantics

- `flashcards.word_key` is a generated column, `lower(btrim(regexp_replace(word, '\s+', ' ', 'g')))`
  (`key_folding.sql:12`). It is unique per user (`flashcard_data_contract.sql:23`).
- `save_flashcard` (`key_folding.sql:41-111`):
  - It normalises the word (`:57`) and inserts with `on conflict (user_id, word_key) do nothing` (`:75`).
  - On a conflict it looks the card up by `word_key = lower(v_word)` (`:81-84`).
  - **The existing card's translation, meanings, example and CEFR are not updated.**
  - Tags are normalised the same way, created `on conflict do nothing`, and linked `on conflict do nothing`
    (`:91-107`), so re-tagging with the same lesson is idempotent.
- A duplicate word inside one set is an inference from this code; no test runs it. The second occurrence
  conflicts with the first, which was inserted earlier in the same call, so it would count as `merged` with
  `merged = true` and keep the first item's content. This matches FR-005's "each word exists only once"; whether
  the second outcome row should count in the rate is an open question.
- Whitespace history: an impl-review fix (F1) changed `btrim()` (spaces only) to collapse all whitespace, after a
  tab-prefixed word produced a second card (`key_folding.sql:1-5`). `check-rls.mjs:128` and `:150` cover
  `"give  up"` and `"\tgive up\n"`.

### #1 Outcome record shape

- Table `proposal_outcomes` (`proposal_outcomes.sql:10-28`, `source` added at `manual_outcomes.sql:11-12`):
  - `id`
  - `user_id` (default `auth.uid()`)
  - `set_id`
  - `word`
  - generated `word_key`
  - `outcome`, checked against 5 values
  - `merged`
  - `model` (nullable, ≤100)
  - `tag_name` (nullable, ≤50)
  - `source` (`lesson` | `manual`, default `lesson`)
  - `created_at`
- RLS allows select-own and insert-own only. There are no update or delete policies, so the rows are append-only
  (`proposal_outcomes.sql:38-46`). The append-only rule is checked at `check-rls.mjs:348`.
- The insert-own policy checks only `user_id = auth.uid()`. A signed-in client can therefore insert an outcome row
  directly with an explicit `created_at`. This is an inference from the policy text; the plan could use it to
  backdate rows for `recent = false`.
- The PRD mapping (`context/foundation/prd.md:61-62`, `:88`):
  - "Błędne" → `rejected_wrong`
  - "Znam / nieprzydatne" → `rejected_known`
  - "Za łatwe" → `rejected_too_easy`
  - accepted → `accepted_unchanged` / `accepted_corrected`

### #2 Migration order, called functions, production path

- There are 10 migrations, in this order:
  1. `20261110210825_flashcard_data_contract`
  2. `…221827_flashcard_key_folding`
  3. `…224353_proposal_outcomes`
  4. `20261111144401_profiles`
  5. `…152142_profiles_updated_at`
  6. `…184853_manual_outcomes`
  7. `…214624_flashcard_tag_edit`
  8. `20261113200854_review_session`
  9. `20261114145441_outcome_stats`
  10. `…223000_outcome_stats_user_filter`
- Two of them redefine a function that is in scope:
  - `accept_proposal_set` is **dropped and recreated** with a new 4th parameter `p_source default 'lesson'`
    (`manual_outcomes.sql:22-24`).
  - `proposal_outcome_stats` is `create or replace`d with an added `user_id` filter
    (`outcome_stats_user_filter.sql:1-5`).
  - Both are the "same name, new behaviour after a migration" pattern behind risk #2.
- The app calls 7 RPCs. Sub-agent sweep of `src/`, verified for the 3 in scope:
  - `save_flashcard` (`flashcards.service.ts:109`; the sub-agent found no route caller, not certain)
  - `accept_proposal_set` (`:137`)
  - `add_flashcard_tag` (`:266`)
  - `review_queue` (`review.service.ts:83`)
  - `record_review` (`:114`)
  - `set_flashcard_mastered` (`:135`)
  - `proposal_outcome_stats` (`stats.service.ts:45`)
- No RPC result is parsed with zod; the code reads values straight off `data`.
- The contract is written down in `docs/reference/contract-surfaces.md:17` (`accept_proposal_set`), `:26`
  (`proposal_outcome_stats`) and `:59` (`getQualityStats`). This is the natural oracle for a contract test besides
  the PRD.
- Production path: migrations are additive only and reach production by a manual `npx supabase db push` before the
  code (AGENTS.md:7; README ~:125). Types are regenerated with `npm run db:types` from the local DB and committed
  (AGENTS.md:8, :27).
- The generated types (`src/db/database.types.ts:306-397`) cover all the RPCs, with these gaps:
  - All arguments are typed non-null, so callers cast nulls.
  - `proposal_outcome_stats.model` is typed non-null, though the rows can hold null.
  - `n` may be a string at runtime.
  - `review_queue` has nullable fields, worked around with `.overrideTypes` (`stats.service.ts:15-21`,
    `review.service.ts:48`).
  - So a typecheck cannot catch these shape drifts. Only a call against a real DB can.

### #6 Quality rate — aggregation vs formula

- SQL `proposal_outcome_stats()` (`outcome_stats_user_filter.sql:5-20`):
  - `language sql stable security invoker`.
  - It groups the caller's rows (`where po.user_id = (select auth.uid())`) by source, model, outcome and
    `recent` (`created_at >= now() - interval '30 days'`), and counts them as `n bigint`.
  - The `now()` boundary makes the `recent` flag time-dependent. A test can control it only through row
    `created_at`, not through a clock.
- TypeScript (`stats.service.ts:33-56`): `toOutcomeCount` drops rows with an unknown source or outcome, or a
  non-finite `Number(n)`. **Those rows are skipped silently.** A renamed outcome value in a future migration would
  therefore lower the counts without any error.
- `qualityRate` (`quality-stats.ts:71-82`):
  - The formula is `accepted/(accepted+wrong)`, where `accepted = unchanged + corrected`.
  - `rejected_known` and `rejected_too_easy` are ignored.
  - The rate is `null` when nothing was rated; `unchangedShare` is `null` when nothing was accepted.
  - This matches the PRD primary criterion (`prd.md:38`) and the secondary one (`prd.md:42`).
- `buildQualityStats` (`quality-stats.ts:102-125`):
  - The lesson rate is computed from `source = 'lesson'` only. Manual rows get their own rate.
  - Lesson rows are grouped per model, with a null model sorted last.
  - Word selection counts known and too-easy rejections from lesson rows.
  - `hasData` is any `n > 0`.
- Rounding: `StatsView.astro:16` uses `Math.round` with 0 decimals (1 for the target) and the `pl-PL` format. The
  target check is at one-decimal precision (`:23`), and a null rate shows as "—". This file has uncommitted
  changes in the working tree.
- The unit tests `src/lib/ai/quality-stats.test.ts` and `src/lib/services/stats.service.test.ts` exist (names
  only, not read). The DB side is covered only by `check-rls.mjs:1259-1279`: totals equal the own row count,
  every row is recent, and B sees none of A's rows. **Nothing asserts the rate value from a known outcome set
  end to end.**

### Test and CI infrastructure available to Phase 1

- `vitest.config.ts:11` includes `src/**/*.test.ts` only. It sets no environment and no setup files, and has the
  alias `@ → ./src` (`:7`).
- The CI `ci` job runs `npm test` with **no database** (`ci.yml:10-28`). So a DB test matched by that glob would
  run there and fail, unless the plan gives it a separate include or config, or a skip guard.
- The CI `smoke` job (`ci.yml:30-63`):
  - It installs Supabase CLI pinned to 2.117.0 (`:38-41`; v3 rejects the `[inbucket]` section).
  - `supabase start -x …` applies all migrations to a fresh DB (`:45`).
  - It captures only `API_URL` and `ANON_KEY` (`:46`). No service-role key is captured.
  - It runs `check:rls` (`:52-55`), then a build and `smoke` (`:56-61`), then `supabase stop --no-backup`
    (`:62-63`).
  - This is the job where a DB integration step fits.
- The local DB runs Postgres 17 (`config.toml:36`) on API port 54321 and DB port 54322.
  - Signup is enabled (`:204`) and email confirmation is off (`:209`), so anon-key `signUp` returns a session.
  - The seed is enabled with `./seed.sql` (`:60-65`), but `supabase/seed.sql` does not exist. A from-zero DB
    therefore has no seed rows, which suits the "DB seeded differently from migrations" anti-pattern in §2.
- The precedent is `scripts/check-rls.mjs`:
  - It creates users with anon-key `signUp`, timestamped emails and a fixed password (`:14`, `:47-53`, `:107-109`).
  - The per-user clients use `persistSession:false` (`:17-21`).
  - It has its own `step()`/`report()` harness and exits 1 on any failure (`:25-45`).
  - There is no cleanup; each run relies on unique emails and a throwaway stack.
  - The sub-agent read it in full only to `:200`, plus a grep of the rest.
- Locally, Supabase CLI 2.117.0 is installed. Memory notes a port clash and the rule "never build while astro dev
  runs" (local smoke setup).

## Code References

- `src/pages/api/proposal-sets.ts:28` — `POST /api/proposal-sets` (the set-acceptance entry point)
- `src/lib/ai/outcomes.ts:65-80` — `classifyOutcome` (unchanged vs corrected)
- `src/lib/ai/outcomes.ts:106-155` — `acceptRequestSchema` with its refinements; no duplicate-word check
- `src/lib/ai/outcomes.ts:166-181` — `toAcceptSetItems` (which content and word are recorded)
- `src/lib/services/flashcards.service.ts:132-153` — the single `accept_proposal_set` RPC call
- `supabase/migrations/20261110221827_flashcard_key_folding.sql:12,41-111` — `word_key` rule and `save_flashcard` (merge keeps content)
- `supabase/migrations/20261110224353_proposal_outcomes.sql:10-46` — `proposal_outcomes` table and RLS
- `supabase/migrations/20261111184853_manual_outcomes.sql:11-115` — `source` column and the live `accept_proposal_set`
- `supabase/migrations/20261114223000_outcome_stats_user_filter.sql:5-20` — the live `proposal_outcome_stats`
- `src/lib/services/stats.service.ts:15-56` — row override types, `toOutcomeCount` (silent skip), `getQualityStats`
- `src/lib/ai/quality-stats.ts:71-125` — `qualityRate`, `buildQualityStats`
- `src/components/stats/StatsView.astro:16-31` — rounding, target comparison, null display
- `src/db/database.types.ts:306-397` — generated function types (gaps listed above)
- `docs/reference/contract-surfaces.md:17,26,59` — documented contracts for the two RPCs and `getQualityStats`
- `scripts/check-rls.mjs:263-400,1233-1286` — existing DB checks for acceptance and stats
- `.github/workflows/ci.yml:10-28,30-63` — `ci` job (no DB) and `smoke` job (local Supabase)
- `vitest.config.ts:7,11` — alias and include glob
- `supabase/config.toml:36,60-65,204,209` — PG 17, missing seed file, signup and confirmations

## Architecture Insights

- The contract is split across languages. The SQL owns the transaction, matching, merge and outcome rows; the
  TypeScript owns classification (unchanged vs corrected, which word is recorded) and the rate formula. A suite
  that only calls the RPC with pre-classified items does not test FR-013 classification. A suite that goes through
  `toAcceptSetItems` → RPC → `getQualityStats` covers both sides of that boundary.
- The oracle must come from the PRD (`prd.md:38`, `:42`, `:61-62`, `:88-92`) and `contract-surfaces.md`, not from
  `qualityRate` (§2 anti-pattern "recomputing the metric with production code").
- All the RPCs in scope are `security invoker` and filter by `auth.uid()`. Tests therefore need a real
  signed-in user. A service-role client would get no stats rows (`outcome_stats_user_filter.sql:1-3`), and CI
  does not capture that key anyway.

## Historical Context (from prior changes)

- `context/archive/2026-11-10-flashcard-data-contract/plan.md`:
  - "No pgTAP, no schema-drift check in CI, no seed data" (`:45`) — supported; it is still true today.
  - Isolation and DB behaviour were delegated to `check:rls`, and the unit tests use stubs (`:160-162`,
    `:234-236`) — supported.
- `context/archive/2026-11-14-acceptance-rate-stats/plan.md`: `proposal_outcome_stats` was verified by a `check:rls`
  S-07 section plus a manual comparison with counts in Studio (`:140`, `:158`, `:164`, `:287`). Supported: the S-07
  section exists at `check-rls.mjs:1233`. The manual Studio check left no automated trace.
- `context/archive/2026-11-14-skip-known-words/plan.md`: added a `check:rls` S-09 section (`:105`, `:123`, `:200`).
  Supported (`check-rls.mjs:1193-1231`).
- Every earlier DB-facing change extended `check-rls.mjs`, and none of those plans recorded any SQL testing as
  deferred. Phase 1 is the first change to bring a DB suite under Vitest.

## Related Research

- Not applicable. No earlier `research.md` in `context/changes/**` or `context/archive/**` was consulted for this
  topic.

## Open Questions

These are choices for `/10x-plan` or the user; they are not facts that are still missing.

1. **Suite home:** Vitest under a separate config/include (for example a `test:db` script) run in the `smoke` job,
   or more `check-rls.mjs` steps? Test plan §4 names "Vitest + local Supabase", which points to Vitest, and the
   `ci` job's `npm test` must not pick the suite up.
2. **A duplicate word inside one set:** no code path rejects it. The DB merges it (inferred). Should the second
   outcome row count in the quality rate? This is a product rule to settle with the PRD before writing the
   expected values.
3. **An accepted `inCollection` item is recorded as `accepted_unchanged`.** It counts toward the rate even though
   the user could not edit it (`outcomes.ts:168`). The PRD formula does not say how to treat it; confirm before
   asserting.
4. **Silent skip of unknown outcome or source values** (`stats.service.ts:33-40`). Should the contract test assert
   that `proposal_outcome_stats` returns only the 5 known outcomes and 2 known sources, so that drift fails loudly?
5. **Backdating for `recent = false`:** insert outcome rows directly with an explicit `created_at` (the insert-own
   policy allows it, inferred), or leave the 30-day boundary to Phase 2's time-boundary pattern.
6. **Post-`db push` manual smoke** (§5, recommended after Phase 1): decide whether this phase writes the checklist
   or only the cookbook §6.2 entry.
