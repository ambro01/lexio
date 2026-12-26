# SQL Data Contract Test Suite Implementation Plan

## Overview

Test plan §3 Phase 1 (risks #1, #2, #6): add the project's first DB integration + contract suite, run by Vitest against a
local Supabase built from zero by the migrations, and make it a required step of the CI `smoke` job. The suite proves that
accepting a reviewed set leaves exactly the collection and outcome records the PRD rules imply, that the two in-scope SQL
functions return the shapes the app relies on, and that the AI content-quality rate equals the value computed by hand from
the PRD formula. It closes with the §6.2 cookbook entry and a short post-`db push` checklist.

## Current State Analysis

- DB behaviour is checked only by `scripts/check-rls.mjs` (a PASS/FAIL script in the CI `smoke` job). It covers a
  simple 2-accept/1-reject set, a merge that keeps the translation, rollback on a bad item and stats totals = row count.
  It does not cover a set mixing all outcomes, a duplicate word inside one set, the rate value against the PRD, or
  `recent = false` rows (research §"#6", §"Test and CI infrastructure").
- Vitest unit tests (`vitest.config.ts:11`, `src/**/*.test.ts`) use stub clients; the CI `ci` job runs `npm test` with no DB.
- The contract is split across languages: TypeScript classifies (`toAcceptSetItems`, `classifyOutcome`) and computes the
  rate (`qualityRate`, `buildQualityStats`); SQL owns the transaction, word matching, merge and outcome rows
  (`accept_proposal_set`, `save_flashcard`, `proposal_outcome_stats`).
- Generated types do not prove the stats shape: `model` is typed non-null but can be null, `n` (bigint) may arrive as a
  string, and `getQualityStats` silently skips unknown `source`/`outcome` values (`stats.service.ts:33-40`).

## Desired End State

`npm run test:db` (with `SUPABASE_URL`/`SUPABASE_KEY` of a local stack) runs a Vitest suite under `tests/db/` that passes on
a from-zero DB and fails loudly when any asserted rule or shape drifts. `npm test` still runs only unit tests and needs no
DB. The CI `smoke` job runs `test:db` after `check:rls`, so a red suite fails CI. `context/foundation/test-plan.md` §5 marks
the gate as wired and §6.2 explains how to add the next DB test, including the post-`db push` checklist.

### Key Discoveries:

- Services are DB-client-parameterised and import no `astro:*`: `acceptProposalSet(client, input)`
  (`src/lib/services/flashcards.service.ts:131`), `getQualityStats(client)` (`src/lib/services/stats.service.ts` ~`:43`),
  `acceptRequestSchema` / `toAcceptSetItems` (`src/lib/ai/outcomes.ts:80`, `:110`) — so a test can drive the full
  TS↔SQL chain with a real anon client.
- Word matching: `word_key = lower(btrim(regexp_replace(word, '\s+', ' ', 'g')))`
  (`supabase/migrations/20261110221827_flashcard_key_folding.sql:12`); a merge keeps the existing card's content and only
  adds the tag (`:67-107`).
- An accepted `inCollection` item stores the AI original and is always `accepted_unchanged` (`outcomes.ts:112`).
- `proposal_outcome_stats` is `security invoker`, filtered by `auth.uid()` — a service-role client sees no rows
  (`20261114223000_outcome_stats_user_filter.sql:1-20`); tests need a real signed-in user, as `check-rls.mjs:47-53` does.
- Local auth: signup enabled, email confirmation off (`supabase/config.toml:204`, `:209`), so anon `signUp` returns a session.
- CI `smoke` job already starts a from-zero Supabase and exports `API_URL`/`ANON_KEY` (`.github/workflows/ci.yml:45-55`).
- `tsconfig.json` includes `**/*`, so files under `tests/` are type-checked by `astro check` and linted by ESLint.
- Oracle sources: PRD rate definition (`context/foundation/prd.md:38`, `:42`), outcome mapping (`prd.md:61-62`, `:88`),
  and `docs/reference/contract-surfaces.md` (`accept_proposal_set`, `proposal_outcomes`, `proposal_outcome_stats`,
  `getQualityStats`).

## What We're NOT Doing

- No production code changes: no schema/migration change, no duplicate-word validation in `acceptRequestSchema`, no
  change to `inCollection` classification, no logging of skipped stats rows in `getQualityStats`.
- No route-level (HTTP) test of `POST /api/proposal-sets` (status codes 401/415/400/503) and no e2e/browser test.
- No changes to `scripts/check-rls.mjs`; overlapping steps stay there (isolation is extended in §3 Phase 3).
- No tests for review queue, ownership by id, known-word suppression or model output (§3 Phases 2–4).
- No automated check against production; the post-`db push` step is a manual checklist.
- No fix for the observation that a signed-in user can insert their own backdated outcome rows (the insert-own policy
  allows it); it is recorded in §6.5 as a note, not addressed here.
- No configuration of GitHub branch protection ("required status check"); that is a repository setting the owner manages.

## Implementation Approach

A separate Vitest config (`vitest.db.config.ts`) and script (`test:db`) keep DB tests out of the `ci` job's `npm test`.
Each test file signs up its own fresh user (unique e-mail), so files are independent and no cleanup is needed on a
throwaway stack. Tests enter at the service layer: build a client request body → `acceptRequestSchema.parse` →
`toAcceptSetItems` → `acceptProposalSet` → read the DB (own-user selects) and `getQualityStats`. Every expected value is
written as a literal derived by hand from the PRD and contract-surfaces, never computed with `qualityRate` or any
production helper. The raw RPC shape is asserted separately so drift fails loudly even though the service skips unknown
values.

## Critical Implementation Details

- **Oracle discipline**: expected rates are literal fractions in the test (e.g. `4 / 6`), with a comment showing the PRD
  formula applied to the fixture counts. Importing `qualityRate`/`buildQualityStats` into a DB test file to compute an
  expectation defeats risk #6.
- **Backdating exception**: `recent = false` rows are produced by a direct `insert` into `proposal_outcomes` with
  `created_at = now() - 31 days` as the test user. This is a test-only exception to the AGENTS.md rule "write outcome
  records only through `accept_proposal_set`"; keep it in one helper with a comment saying so, and never in `src/`.
- **Duplicate-word expectation is an inference** from `save_flashcard` (`on conflict do nothing`, then lookup). If the
  first run shows different behaviour, stop and report instead of adjusting the expectation to match.
- **Auth rate limit**: the local stack limits sign-ups per IP; keep the total number of users per run small (one per file,
  ~4–5) and run files sequentially (`fileParallelism: false`) to stay under it alongside `check:rls`.

## Phase 1: Harness + RPC contract (#2)

### Overview

A runnable DB suite skeleton and the first contract test: on a from-zero DB, `accept_proposal_set` and
`proposal_outcome_stats` return the shapes the app relies on.

### Changes Required:

#### 1. DB Vitest config and script

**File**: `vitest.db.config.ts`, `package.json`

**Intent**: Run DB tests with their own config, never picked up by `npm test`.

**Contract**: `vitest.db.config.ts` uses the same `@ → ./src` alias as `vitest.config.ts`, `include: ["tests/db/**/*.test.ts"]`,
a generous `testTimeout` (~30 s), `fileParallelism: false`. New script `"test:db": "vitest run --config vitest.db.config.ts"`.
`vitest.config.ts` is unchanged (its `src/**` include already excludes `tests/`).

#### 2. Test support helpers

**File**: `tests/db/support.ts`

**Intent**: One place for env, client and user setup, following the `check-rls.mjs` precedent.

**Contract**:

- Reads `SUPABASE_URL` / `SUPABASE_KEY`; when either is missing it **throws** with a message naming `npx supabase status -o env`
  (a required gate must not silently skip).
- `newClient()` → `SupabaseClient<Database>` with `persistSession: false, autoRefreshToken: false, detectSessionInUrl: false`.
- `signUpUser(label)` → `{ client, userId }`, unique e-mail per call (label + timestamp + random suffix), fixed test
  password; throws if no session is returned.
- `lessonBody(...)` / item builders that produce a client `AcceptRequestBody` (`outcomes.ts:102`) so tests describe sets
  in PRD terms (decision, original, inCollection, final).
- `insertBackdatedOutcome(client, row, daysAgo)` — the test-only direct insert (see Critical Implementation Details).

#### 3. RPC contract test

**File**: `tests/db/rpc-contract.test.ts`

**Intent**: Prove the raw shapes of the two in-scope functions against `docs/reference/contract-surfaces.md`, so migration
drift fails here and not on production.

**Contract** (own fresh user):

- `accept_proposal_set` via `acceptProposalSet` on a small lesson set returns `{ created, merged, rejected }` numbers; the
  raw RPC returns exactly one row with exactly the keys `created_count`, `merged_count`, `rejected_count` (numbers).
- A three-argument raw call (no `p_source`) is stored with `source = 'lesson'` (the documented default).
- Raw `proposal_outcome_stats` rows have exactly the keys `source`, `model`, `outcome`, `recent`, `n`; every `source` ∈
  {`lesson`, `manual`}, every `outcome` ∈ the 5 documented values, `model` is a string or null, `recent` is boolean, and
  `Number(n)` is a finite integer.
- Σ `Number(n)` over the rows equals the user's own `proposal_outcomes` row count (select own rows), so no row is dropped
  by an unknown value.
- A row with a null model (written with the test-only direct insert, `model = null`) comes back as its own group with
  `model === null` — the case the generated type (`model: string`) hides.

### Success Criteria:

#### Automated Verification:

- `npm run test:db` passes against a freshly reset local stack (`npx supabase db reset` first)
- `npm run test:db` without `SUPABASE_URL`/`SUPABASE_KEY` fails with the helper's message (not "0 tests" / skip)
- `npm test` passes and its output lists no file under `tests/db/`
- `npm run lint` and `npx astro check` pass with the new files

#### Manual Verification:

- Temporarily renaming an outcome value in the raw-shape expectation (or the enum list) makes the contract test fail with a readable message, then revert

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual
confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Set acceptance + quality rate (#1, #6)

### Overview

The behavioural core: a mixed set yields exactly the PRD collection and outcome records, and the rate equals the
hand-computed PRD value for a fixed outcome set, including all vs recent, manual apart and empty data.

### Changes Required:

#### 1. Set acceptance test

**File**: `tests/db/proposal-set.test.ts`

**Intent**: Prove risk #1 end to end through schema → transform → RPC, with expectations from PRD FR-005 / FR-013 and the
`accept_proposal_set` contract.

**Contract** (one fresh user per `describe`, sets described in PRD terms):

- **Mixed set.** Setup: lesson set `L0` accepts "run out". Then lesson set `L1` (one model) with: "give up" new, accepted
  unchanged; "run out" `inCollection`, accepted (AI original differs from the stored card); "take off" new, accepted with an
  edited translation; and one each of "Znam / nieprzydatne", "Za łatwe", "Błędne".
  Expected: result `{ created: 2, merged: 1, rejected: 3 }`; the collection holds exactly "run out", "give up", "take off";
  "run out" keeps its `L0` translation and has tags `L0` and `L1`; "take off" stores the edited translation; no card for
  the rejected words; `L1` has 6 outcome rows sharing one `set_id`, with `accepted_unchanged` (give up, `merged=false`),
  `accepted_unchanged` (run out, `merged=true`), `accepted_corrected` (take off, word = final word), `rejected_known`,
  `rejected_too_easy`, `rejected_wrong` (each `merged=false`, word = AI original), all `source='lesson'`, `tag_name='L1'`.
  The user's lesson rate is `4 / 5` (L0: 1 unchanged; L1: 2 unchanged + 1 corrected, 1 wrong; known/too-easy excluded).
- **Duplicate word in one set** (pinned current behaviour). One set accepts "Give up" and "give up" (both new, different
  translations). Expected: `{ created: 1, merged: 1, rejected: 0 }`; one card with the first item's translation; 2
  outcome rows, the second `merged=true`; both count toward the rate (rate `2 / 2`, `accepted = 2`).
- **Rollback.** `acceptProposalSet` with a valid item followed by an item carrying an unknown outcome (cast past the type)
  throws `FlashcardStoreError` mentioning `22023`; afterwards the user has no new card and no new outcome row.

#### 2. Quality rate test

**File**: `tests/db/quality-rate.test.ts`

**Intent**: Prove risk #6: `getQualityStats` on a known outcome set equals the PRD formula computed by hand.

**Contract** (fresh user; expectations as literals with the formula in a comment):

- **Empty user**: `hasData === false`, `lesson.all.rate === null`, `lesson.recent.rate === null`, `manual.all.rate === null`.
- **Fixed set**: one lesson set (model A) with 3 unchanged, 1 corrected, 2 wrong, 1 known, 2 too easy; one manual save
  (accepted unchanged); two backdated (31 days) lesson rows `rejected_wrong` for model A.
  Expected:
  - `lesson.recent`: rate `4 / 6`, `rated 6`, `accepted 4`, `unchangedShare 3 / 4`
  - `lesson.all`: rate `4 / 8`, `rated 8`
  - `manual.all`: rate `1 / 1`, and the lesson figures do not include it
  - `wordSelection.all`: `{ known: 1, tooEasy: 2 }`
  - `lessonByModel`: one entry for model A with the same all and recent figures
  - `hasData === true`

### Success Criteria:

#### Automated Verification:

- `npm run test:db` passes on a freshly reset local stack, including `proposal-set.test.ts` and `quality-rate.test.ts`
- `npm run lint` and `npx astro check` pass
- No DB test file imports `qualityRate`, `buildQualityStats` or `classifyOutcome` to compute an expected value (grep `tests/db/`)

#### Manual Verification:

- Each expected rate in the test has a comment showing the PRD formula on the fixture counts, and a reviewer can recompute it by hand
- Temporarily changing one expected literal (e.g. `4 / 6` → `5 / 6`) makes exactly the related test fail, then revert

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual
confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: CI gate + cookbook

### Overview

Make the suite a required CI step and write down how to add the next DB test and how to smoke production after `db push`.

### Changes Required:

#### 1. CI smoke job step

**File**: `.github/workflows/ci.yml`

**Intent**: Run the DB suite on the from-zero stack the `smoke` job already starts, so a red suite fails CI.

**Contract**: one new step in the `smoke` job, right after "Check RLS isolation and flashcard data contract", that sources
`supabase.env` and runs `SUPABASE_URL="$API_URL" SUPABASE_KEY="$ANON_KEY" npm run test:db`. No other job or step changes.

#### 2. Test plan updates

**File**: `context/foundation/test-plan.md`

**Intent**: Fill the cookbook and record the gate as wired, as §3 Phase 1 requires.

**Contract**:

- §5 "DB integration + contract" row: Where = CI `smoke` job (`npm run test:db`), Required = required.
- §6.2 replaces the TBD: location (`tests/db/`), naming (`<area>.test.ts`), config/script (`vitest.db.config.ts`,
  `npm run test:db` with env from `npx supabase status -o env`), one fresh user per file via `tests/db/support.ts`, the
  service-layer entry (schema → `toAcceptSetItems` → service), oracle rule (literal expectations from the PRD /
  contract-surfaces, never production helpers), reference tests (`tests/db/proposal-set.test.ts`,
  `tests/db/quality-rate.test.ts`, `tests/db/rpc-contract.test.ts`), the backdating exception, and when to add a raw-shape
  assertion (any new or redefined RPC the app reads).
- §6.2 adds a "Post-`db push` checklist" of 3–5 steps: apply migrations with `db push` before deploying code; on
  production sign in with a test account and accept a 2-item lesson set (one accept, one "Błędne"); confirm the new card
  and tag in `/collection`; confirm `/stats` shows the change; only then deploy the code.
- §6.5 appends a Phase 1 note: what is covered, the pinned rules (duplicate word counts twice; `inCollection` acceptance
  counts as unchanged), and the observation that the insert-own policy allows a user to backdate own outcome rows.
- "Last updated" date set to the implementation date.

#### 3. Agent instructions

**File**: `AGENTS.md`

**Intent**: Agents know the DB suite exists and how to run it.

**Contract**: one bullet in `## Commands` for `npm run test:db` (Vitest DB suite under `tests/db/`, config
`vitest.db.config.ts`, needs `SUPABASE_URL`/`SUPABASE_KEY` of the local stack, CI runs it in the smoke job); the `npm test`
bullet notes that DB tests are not part of it.

### Success Criteria:

#### Automated Verification:

- The CI `smoke` job runs `npm run test:db` and passes on the pushed commit (`gh run view` / `gh run watch`)
- `npm run lint` passes
- `grep -n "test:db" .github/workflows/ci.yml AGENTS.md context/foundation/test-plan.md` finds the step and both doc entries

#### Manual Verification:

- §6.2 reads as a complete answer to "how do I add a DB test for X?" for someone who has not seen this plan
- The post-`db push` checklist is short enough to run in under 5 minutes and names the db push → deploy order

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual
confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- None added; existing unit tests stay as they are and must keep passing.

### Integration Tests:

- `tests/db/rpc-contract.test.ts` — raw shapes of `accept_proposal_set` and `proposal_outcome_stats` (#2).
- `tests/db/proposal-set.test.ts` — mixed set, duplicate word, rollback (#1).
- `tests/db/quality-rate.test.ts` — empty user, fixed outcome set with all/recent, manual apart (#6).

### Manual Testing Steps:

1. `npx supabase db reset`, then `npm run test:db` with env from `npx supabase status -o env` — all green.
2. Flip one expected literal and see the related test fail; revert.
3. Run `npm test` and confirm no `tests/db/` file is listed.

## Performance Considerations

The suite runs once per CI `smoke` job against a local stack; a handful of users and sets should keep it well under a
minute. Files run sequentially to respect the local auth sign-up rate limit.

## Migration Notes

None — no schema changes. The suite must pass against the migrations as they are; a later migration that breaks it is
exactly the drift risk #2 describes.

## References

- Related research: `context/changes/testing-sql-data-contract/research.md`
- Test plan: `context/foundation/test-plan.md` §2 (#1, #2, #6), §3 Phase 1, §5, §6.2
- Contract: `docs/reference/contract-surfaces.md`
- PRD: `context/foundation/prd.md:38`, `:42`, `:61-62`, `:88`
- Precedent: `scripts/check-rls.mjs:14-53` (signup, client, harness)
- Entry chain: `src/lib/ai/outcomes.ts:80-122`, `src/lib/services/flashcards.service.ts:131-152`, `src/lib/services/stats.service.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Harness + RPC contract (#2)

#### Automated

- [x] 1.1 `npm run test:db` passes against a freshly reset local stack — 9a91f40
- [x] 1.2 `npm run test:db` without env fails with the helper's message — 9a91f40
- [x] 1.3 `npm test` passes and lists no file under `tests/db/` — 9a91f40
- [x] 1.4 `npm run lint` and `npx astro check` pass with the new files — 9a91f40

#### Manual

- [x] 1.5 Renaming an outcome value in the expectation makes the contract test fail readably — 9a91f40

### Phase 2: Set acceptance + quality rate (#1, #6)

#### Automated

- [x] 2.1 `npm run test:db` passes including `proposal-set.test.ts` and `quality-rate.test.ts` — 517aac6
- [x] 2.2 `npm run lint` and `npx astro check` pass — 517aac6
- [x] 2.3 No DB test imports production metric helpers to compute expectations — 517aac6

#### Manual

- [x] 2.4 Every expected rate has a PRD-formula comment a reviewer can recompute — 517aac6
- [x] 2.5 Changing one expected literal fails exactly the related test — 517aac6

### Phase 3: CI gate + cookbook

#### Automated

- [x] 3.1 CI `smoke` job runs `npm run test:db` and passes — 929fafe
- [x] 3.2 `npm run lint` passes — 929fafe
- [x] 3.3 `test:db` is found in ci.yml, AGENTS.md and test-plan.md — 929fafe

#### Manual

- [x] 3.4 §6.2 is a complete "how to add a DB test" answer — 929fafe
- [x] 3.5 Post-`db push` checklist runs in under 5 minutes and names the order — 929fafe
