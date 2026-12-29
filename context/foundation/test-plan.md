# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-12-29

## 1. Strategy

Tests follow three non-negotiable principles for this project:

1. **Cost × signal.** The cheapest test that gives a real signal for the
   risk wins. Do not promote to e2e because e2e "feels safer." Do not put a
   vision model on top of a deterministic visual diff that already catches
   the regression.
2. **User concerns are first-class evidence.** Risks anchored in "the
   team is worried about X, and the failure would surface somewhere in
   <area>" carry the same weight as PRD lines or hot-spot data.
3. **Risks are scenarios, not code locations.** This plan documents _what
   could fail_ and _why we believe it's likely_ — drawn from documents,
   interview, and codebase _signal_ (churn, structure, test base). It does
   NOT claim to know which line owns the failure. That knowledge is
   produced by `/10x-research` during each rollout phase. If the plan and
   research disagree about where the failure lives, research is the
   ground truth.

Hot-spot scope used for likelihood weighting: `src/`, `supabase/migrations/`, `scripts/` (excluding generated DB types, `/dev/` kitchen-sink pages, build output). The 90-day window is the primary likelihood signal for logic; the 30-day window is dominated by UI-contract restyles.

## 2. Risk Map

The top failure scenarios this project must protect against, ordered by
risk = impact × likelihood. Risks are failure scenarios in user / business
terms, not test names. The Source column cites the _evidence that surfaced
this risk_ — never a specific file as "where the failure lives" (that is
research's job, see §1 principle #3).

| #   | Risk (failure scenario)                                                                                                                                                                                                                                          | Impact | Likelihood | Source (evidence — not anchor)                                                                                                                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Accepting a reviewed lesson leaves the collection wrong: an accepted card is missing, an existing word is duplicated instead of gaining the lesson tag, the tag is lost, or outcome records do not match the review decisions (one per proposal, correct reason) | High   | High       | PRD FR-005, US-01 acceptance criteria, Guardrails; interview Q4; hot-spot dirs `src/lib/services` (36 commits/90d), `supabase/migrations` (10/90d)                                                                                                                                                                  |
| 2   | After a migration an SQL function returns a different result or shape than the app expects — green locally, broken on production after `db push`                                                                                                                 | High   | High       | interview Q2 (burned before); AGENTS.md hard rule: migrations reach production by manual `db push`; hot-spot dir `supabase/migrations` (10/90d)                                                                                                                                                                     |
| 3   | Review shows the wrong cards: due cards do not come back, "Opanowane" cards appear in general review or vanish from tag review, the session limit is ignored, or a rating does not reschedule the card — unnoticed for weeks                                     | High   | Medium     | PRD FR-010, FR-011; interview Q4; archive `2026-11-13-spaced-review-session`                                                                                                                                                                                                                                        |
| 4   | (abuse) A signed-in user reads, edits, deletes, rates or marks "Opanowane" another user's card by passing its id to an endpoint or database function                                                                                                             | High   | Medium     | PRD NFR "a user never sees another user's flashcards, tags or statistics", Access Control; hot-spot dir `supabase/migrations` (10/90d) — ownership is enforced in the DB (RLS, invoker-only functions, composite ownership keys); `src/pages/api` (26/90d) holds no ownership logic (corrected by Phase 3 research) |
| 5   | A word rejected as "Znam / nieprzydatne" or "Za łatwe" is proposed again in a later lesson, or a word rejected as "Błędne" is suppressed for good                                                                                                                | Medium | Medium     | PRD FR-015; archive `2026-11-14-skip-known-words`; hot-spot dir `src/lib/ai` (38/90d)                                                                                                                                                                                                                               |
| 6   | The AI content-quality rate shows a misleading number: "Znam" or "Za łatwe" rejections leak into it, or unchanged vs corrected acceptances are misclassified                                                                                                     | Medium | Medium     | PRD FR-013 and primary success criterion (≥ 75%); archive `2026-11-14-acceptance-rate-stats`                                                                                                                                                                                                                        |
| 7   | The model returns an invalid or partial response (e.g. after a model switch) and generation presents junk or partial proposals as success instead of a clean error                                                                                               | Medium | Medium     | PRD Guardrails, FR-016 (three switchable models); hot-spot dir `src/lib/ai` (38/90d)                                                                                                                                                                                                                                |

High-impact scenarios deliberately left to observability, not tests: the < 60 s generation NFR (measurement script and runtime logs) and OpenRouter outages.

### Risk Response Guidance

| Risk | What would prove protection                                                                                                                                                                                            | Must challenge                                                                                                                                                                             | Context `/10x-research` must ground                                                                           | Likely cheapest layer                                                                                         | Anti-pattern to avoid                                                                     |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| #1   | Accepting a set that mixes a new word, an already-collected word, an edited proposal and all three rejection reasons yields exactly the collection and outcome records the PRD rules imply                             | "HTTP 200 means everything was saved correctly"                                                                                                                                            | set-acceptance entry point, transaction boundary, word-matching rule (case, whitespace), outcome record shape | integration against a local DB built from migrations                                                          | expected values copied from the SQL logic instead of derived from the PRD                 |
| #2   | A database built from zero by the migrations returns function results and shapes matching the app's contract                                                                                                           | "generated types prove the contract"                                                                                                                                                       | migration order, which DB functions the app calls, how `db push` reaches production                           | integration + contract in CI on a from-zero DB; manual smoke after `db push`                                  | testing against a DB seeded differently from the migrations                               |
| #3   | With a fixed clock and card history: a due card appears, a mastered card is absent from general but present in tag review, the limit holds, a rating moves the due date                                                | "the scheduler library is correct, so the queue is too"                                                                                                                                    | queue and rating functions, time handling, the meaning of "mastered"                                          | integration (DB) + unit at time boundaries                                                                    | depending on the wall clock; happy-path only                                              |
| #4   | User B gets a denial or empty result (never A's data) for every id-based operation on A's card — the same result as for an id nobody owns; removing a tag link is a silent no-op by design — and A's data is unchanged | "RLS on tables covers everything" — it holds only while no function bypasses RLS (`security definer`), the writing functions keep their visibility check and no route uses an admin client | which routes and DB functions take an id, the security mode of those functions                                | integration with two users at the DB layer (extends the existing isolation check); no HTTP route layer needed | testing only the signed-out user; asserting only "A unchanged" (misses an existence leak) |
| #5   | Known and too-easy rejections never return; "Błędne" rejections may return; manual add still allowed                                                                                                                   | "a filter in code means the data is right"                                                                                                                                                 | word normalisation, where rejections are read from                                                            | unit + one integration check on source data                                                                   | building the expected list with the filter under test                                     |
| #6   | For a fixed outcome set the rate equals the value computed by hand from the PRD formula                                                                                                                                | "one definition of the metric is enough"                                                                                                                                                   | the aggregation function vs the formula helper, rounding, empty data                                          | integration on the aggregation + unit on the formula                                                          | recomputing the metric with production code (oracle problem)                              |
| #7   | An invalid, truncated or wrongly shaped model response ends in a clear error and no proposals or records appear                                                                                                        | "we validate the response, so we are safe"                                                                                                                                                 | validation boundary for model output, what the UI shows on error                                              | unit / contract with recorded model responses                                                                 | mocking validation internals instead of feeding a real response                           |

## 3. Phased Rollout

Each row is a discrete rollout phase that will open its own change folder
via `/10x-new`. Status moves left-to-right through the values below; the
orchestrator updates Status as artifacts appear on disk.

| #   | Phase name                  | Goal (one line)                                                                                                                              | Risks covered | Test types                                      | Status   | Change folder                                               |
| --- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------- | -------- | ----------------------------------------------------------- |
| 1   | SQL data contract           | Prove set acceptance, outcome records and the quality aggregation follow PRD rules on a from-zero DB, and make that suite a required CI step | #1, #2, #6    | integration (Vitest + local Supabase), contract | complete | context/archive/2026-12-26-testing-sql-data-contract/       |
| 2   | Review queue and scheduling | Prove due / mastered / limit behaviour holds at time boundaries                                                                              | #3            | integration + unit                              | complete | context/archive/2026-12-26-testing-review-queue-scheduling/ |
| 3   | Ownership by id             | Prove no id-based operation crosses users                                                                                                    | #4            | integration (two users)                         | complete | context/archive/2026-12-26-testing-ownership-by-id/         |
| 4   | Generation guards           | Prove known-word suppression and invalid model output end correctly                                                                          | #5, #7        | unit + contract (recorded responses)            | complete | context/archive/2026-12-27-testing-generation-guards/       |

No dedicated AI-native phase: deterministic tests cover all seven risks more cheaply (see §4 for the optional browser smoke).

Outside the phases, one browser test was added on 2026-12-29 for the part of risk #1 that the DB suite cannot see: the review draft lives in the browser until it is accepted (see §6.6).

## 4. Stack

| Layer                | Tool                                                      | Version              | Notes                                                                                                                                                                                                                           |
| -------------------- | --------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| unit                 | Vitest                                                    | ^5.1.0               | 27 files, all under `src/lib/**`; no globals; modules under test must not import `astro:*`                                                                                                                                      |
| integration (DB)     | Vitest + local Supabase                                   | Supabase CLI 2.117.0 | `tests/db/` (`npm run test:db`, config `vitest.db.config.ts`); runs in the CI smoke job on a from-zero local Supabase                                                                                                           |
| isolation check      | `npm run check:rls` script                                | n/a                  | two-user table check; extended by Phase 3                                                                                                                                                                                       |
| smoke                | `npm run smoke` script                                    | n/a                  | auth flow against production preview                                                                                                                                                                                            |
| API mocking          | none                                                      | —                    | no library. E2E runs use a local OpenRouter mock server (`tests/e2e/mocks/`, see §6.6). Elsewhere only `fetch` is replaced (`fetchImpl`), answering with OpenRouter responses recorded by `npm run record:responses` — see §6.1 |
| e2e                  | Playwright Test, Chromium                                 | ^1.66.1              | `tests/e2e/` (`npx playwright test`), against the production preview with a real local Supabase and a mocked OpenRouter; only for risks that exist only in the browser, see §6.6. Commands and ports: `test-stack.md`           |
| (optional) AI-native | built-in browser / Claude in Chrome — checked: 2026-12-26 | n/a                  | manual agent-driven smoke of `/generate` and `/review` after a deploy or `db push`. When NOT to use: as a regression gate or for anything a DB/integration test asserts                                                         |

Test-base profile: `sparse` — Vitest configured, 27 unit files concentrated in pure helpers; API routes, DB functions and UI islands untested.

**Stack grounding tools (current session):**

- Docs: none — no Context7 or framework docs MCP available in current session; checked: 2026-12-26
- Search: generic web search only (no Exa.ai) — not used; checked: 2026-12-26
- Runtime/browser: built-in browser and Claude in Chrome — possible post-deploy manual smoke, not a gate; checked: 2026-12-26
- Provider/platform: none — no Supabase or GitHub MCP in current session; `gh` CLI and local Supabase CLI cover CI and DB needs; checked: 2026-12-26

## 5. Quality Gates

| Gate                                         | Where                              | Required?                           | Catches                                                                                            |
| -------------------------------------------- | ---------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| lint + `check:ui-literals`                   | local (pre-commit) + CI            | required                            | style and UI-contract drift                                                                        |
| typecheck (`astro check`)                    | CI                                 | required                            | type drift                                                                                         |
| unit (`npm test`)                            | local + CI                         | required                            | helper logic regressions                                                                           |
| DB integration + contract                    | CI `smoke` job (`npm run test:db`) | required                            | set acceptance, outcome and aggregation regressions; migration/contract drift                      |
| isolation (`check:rls` + id-based ownership) | CI smoke job                       | required; extended after §3 Phase 3 | cross-user data access                                                                             |
| `check:client-only`                          | CI after build                     | required                            | pdf.js / browser code in the Worker bundle                                                         |
| smoke against production preview             | CI                                 | required                            | broken auth flow on built output                                                                   |
| E2E (`npx playwright test`)                  | CI `e2e` job                       | required                            | a review draft lost on reload, a broken path from the UI to the collection, an open protected page |
| post-`db push` manual smoke                  | between `db push` and deploy       | recommended after §3 Phase 1        | environment-specific RPC drift (interview Q2)                                                      |

## 6. Cookbook Patterns

How to add new tests in this project. Each sub-section is filled in once
the relevant rollout phase ships; before that, the sub-section reads
"TBD — see §3 Phase <N>."

### 6.1 Adding a unit test

- **Where and run**: next to the module as `*.test.ts`, run with `npm test` (no network, no key). Modules under test must not import `astro:*`; logic that sits in a route moves into a service first, as `generateLessonProposals` did.

**Recorded model responses** (anything that reads an AI answer):

- **Recordings**: `tests/fixtures/openrouter/<model id with "/" as "__">.json`, one full response body per model in `AI_MODELS`. Refresh them with `npm run record:responses` after changing the models, the prompt or the schema. It makes one small paid call per model and needs `OPENROUTER_API_KEY`. Never edit a recording by hand.
- **Entry point**: the real service function (`generateProposals`, `fillWord`, `transcribePage`) with a `fetchImpl` that returns the recording. Never mock the parser or the validation.
- **Bad responses**: damage a recording in test code (`damaged`, `withItems`, `withEndReason`), one `it.each` row per failure, and assert the named error class. A valid body with a failed end reason (`length`, `content_filter`, `error`) is its own case: the JSON alone looks fine.
- **Oracle**: counts and words are literals read from the recording by a person. After a refresh, read the new files and update the literals; never compute them with `parseProposals`.
- **Break-check**: undo the guard, see a test go red, restore it.
- **Reference tests**: `src/lib/services/ai-generation.contract.test.ts` (recordings), `src/lib/services/lesson-proposals.service.test.ts` (stub client for lookups that fail).

**Known-word suppression**:

- The filter rule and the notices are unit tests (`known-words.test.ts`, `generation-notices.test.ts`). A failed or missing lookup uses a stub client, because a real database cannot easily fail on demand.
- That stored rejections are really read back is a DB test: `tests/db/known-words.test.ts` rejects words with `acceptBody`, then calls `generateLessonProposals` with the real client and a stubbed `fetch` (setup as in §6.2, one user per scenario). Write the expected words out; never build them with `toKey` or `dropKnownWords`.

### 6.2 Adding a DB integration test

- **Where**: `tests/db/<area>.test.ts` (e.g. `proposal-set.test.ts`). Config `vitest.db.config.ts` (files run sequentially, 30 s timeouts); never picked up by `npm test`.
- **Run**: `npx supabase start`, then `SUPABASE_URL=<API_URL> SUPABASE_KEY=<ANON_KEY> npm run test:db` with the values from `npx supabase status -o env`. Missing env fails the run (never skips). CI runs it in the `smoke` job on a DB built from zero by the migrations.
- **Setup**: everything comes from `tests/db/support.ts`. One fresh user per file, `signUpUser("<label>")` in a top-level `beforeAll`, or one per scenario when each needs its own history (local Auth allows 30 sign-ups per 5 minutes; a full run uses 15); no cleanup (unique e-mails on a throwaway stack). Anon-key clients only, so RLS applies as in the app.
- **Entry point**: go through the service layer the way the endpoint does. Build the body with `lessonBody(tag, items, model?)`, `proposal(word, overrides?)`, `acceptedItem(original, { final?, inCollection? })`, `rejectedItem(original, decision)`, then `acceptBody(client, body)` (schema → `toAcceptSetItems` → `acceptProposalSet`). Read stats with `getQualityStats(client)`. Read back with `ownCards`, `ownOutcomesByTag`, `ownCardCount`, `ownOutcomeCount`. Call `acceptProposalSet` directly only to send what the schema would reject (see the rollback test).
- **Oracle**: expectations are literals from the PRD and `docs/reference/contract-surfaces.md`, with the formula written out in a comment on the fixture counts (`// rate = (3 + 1) / (3 + 1 + 2)`). Never compute an expected value with a production helper or constant.
- **Backdating exception**: `insertBackdatedOutcome(client, row, daysAgo)` is the only direct write to `proposal_outcomes` (rows older than 30 days, or `model = null`). Keep every such insert in that helper; never copy it into `src/`.
- **Raw-shape assertion**: add one to `rpc-contract.test.ts` for any new or redefined RPC the app reads. Call it with `client.rpc(...).overrideTypes<RawRow[], { merge: false }>()`, assert the exact key set and value types against contract-surfaces; do not trust the generated types.
- **Reference tests**: `tests/db/proposal-set.test.ts` (set acceptance, merge, rollback), `tests/db/quality-rate.test.ts` (aggregation vs PRD formula, 30-day window), `tests/db/review-queue.test.ts` (review queue and ratings against the DB clock, see §6.3), `tests/db/rpc-contract.test.ts` (raw RPC shapes).

**Post-`db push` checklist** (manual, under 5 minutes; migrations first, code second):

1. Apply the migrations with `npx supabase db push` before deploying the code that needs them.
2. On production, sign in with a test account and accept a 2-item lesson set: one accept, one "Błędne".
3. In `/collection`, confirm the new card is there with the lesson tag.
4. In `/stats`, confirm the figures include the set (one more accepted, one more "Błędne").
5. Only then deploy the code.

### 6.3 Adding a test for a time-dependent rule

- **Where**: `tests/db/<area>.test.ts`, with the same harness as §6.2 (one user per file, anon-key clients, `acceptBody` to create cards). A rule decided in SQL against `now()` (e.g. "is due" in `review_queue`) is tested here; pure TS date logic would be a unit test next to its module.
- **Time rule**: never freeze time. The DB compares against its own clock, which fake timers cannot reach, so **no fake timers in `tests/db/`**. Instead place the card's history relative to the current clock with a margin of **at least 1 minute** on every side of a boundary, so clock skew between Node and the DB and test duration cannot flip a result.
- **Making a card due or not due**:
  - _Through the real scheduler_ (preferred when the rule is "a rating reschedules"): `rateCard(client, id, rating, now)` and `setMastered(client, id, mastered, now)` take `now`. A `now` in the past yields a `due` already in the past for the DB clock — e.g. `rateCard(…, "again", new Date(Date.now() - 30 * MINUTE_MS))` makes a really-rated card due again without waiting. `rateCard(…, "good", new Date())` makes it not due.
  - _Hand-made state_ (boundaries and ordering): `writeHandMadeState(client, cardId, { dueOffsetMs, state?, reps? })` from `tests/db/support.ts` — `due = now + dueOffsetMs`. It is the only direct state write; it must be the card's first state write, and it never goes into `src/`.
  - Example, "due tomorrow is not in review today": `writeHandMadeState(client, id, { dueOffsetMs: DAY_MS })`, then `expect(await queueIds(client, { limit: 100 })).not.toContain(id)`; add the edge `{ dueOffsetMs: -MINUTE_MS }` → `toContain(id)`.
- **Read back**: `queueIds(client, { tagId?, limit })` (ids in queue order), `loadReviewQueue` for flags (`isNew`, `mastered`), `stateRow` for the stored `due` / `reps`, `logCount` for `review_log` rows, `cardIdsByWord` / `tagIdByName` for ids.
- **Assertions under fuzz**: the production scheduler fuzzes intervals, so assert relations, never exact intervals: in / not in a queue, order of ids, "stored `due` later than the rating time", "second `due` later than the first", row counts. Exact FSRS intervals belong to `src/lib/review/scheduler.test.ts`.
- **Ordering among new cards**: cards accepted in one `acceptBody` call share `created_at` (ties fall back to random `id` order). To assert their order, create them in separate `acceptBody` calls; otherwise assert them as a set.
- **Exact queue contents**: when a test asserts the whole general queue (e.g. a limit), give it its own `signUpUser(...)` so cards from other `describe` blocks cannot fill it.
- **Reference test**: `tests/db/review-queue.test.ts` (due boundary, due order, limits, unknown tag, "Opanowane" undo, real ratings).

### 6.4 Adding a test for a new id-based endpoint or DB function

- **When**: any new endpoint, service function or RPC that takes a card, tag or other row id from the caller. Add a row to `tests/db/ownership.test.ts`; do not start a new file.
- **Where and run**: `tests/db/ownership.test.ts`, run with `npm run test:db` exactly as in §6.2 (local Supabase, `SUPABASE_URL` / `SUPABASE_KEY` from `npx supabase status -o env`; CI `smoke` job).
- **Two users**: user A owns the fixtures, user B attacks them. Both come from `signUpUser` in the file's `beforeAll`. A gets one card per operation that changes its card (delete, rate, master…), all from one `acceptBody` call, so rows do not depend on test order; ids come from `cardIdsByWord` / `tagIdByName`. Put any state a row needs (reviewed, mastered) in place through the real service (`rateCard`, `setMastered`). B saves a card and tag of its own, so a write that lands in B's account shows up in B's snapshot.
- **Entry point**: the service function the endpoint calls, with B's anon-key client, never a raw table call. Use a raw PostgREST call only where no service exists but PostgREST still exposes the operation (e.g. `tags` update / delete by id).
- **Four assertions per row** (one `it.each` row in `PARITY_ROWS`), in this order:
  1. Snapshot A and B (`snapshot(client)`: every visible row in `flashcards`, `tags`, `flashcard_tags`, `review_states`, plus the `review_log` count).
  2. **Parity**: B's outcome on A's id `toEqual` B's outcome on `crypto.randomUUID()`, and both equal the expected literal (`NOT_FOUND` in most rows). Outcomes are normalised by `outcomeOf` to `{ ok, value }` or `{ ok: false, errorClass }`, so the test never hard-codes a SQL error code. Parity is what catches an existence leak (e.g. a different error for "exists but not yours"), which "A unchanged" alone misses.
  3. **A's and B's snapshots unchanged**.
  4. **A's control** last: A's own call on the same id succeeds. Without it a mistyped fixture id makes every denial pass vacuously.
- **A no-op is allowed only where the route documents it**: if the endpoint answers success for an id the caller cannot see (today only tag-link removal, 204), the expected outcome is `{ ok: true, value: undefined }` and the row also asserts A's data is still there. Anywhere else B must get the same error as for a random id.
- **Never assert only the signed-out user**: anon access is already covered by `check-rls` and revoked `execute`; the risk is a signed-in user with someone else's id.
- **A new RPC must be `security invoker`**: `tests/db/migration-guard.test.ts` fails if any migration (comments stripped) contains `security definer`. Do not weaken the guard to land a definer function; that function would bypass RLS and this suite would not protect it.
- **Red check when adding a row**: replace A's fixture id with a random uuid and confirm the control goes red; where practical, drop the visibility check in a scratch local migration and confirm the parity assertion goes red.
- **Reference tests**: `tests/db/ownership.test.ts` (9 service-layer parity rows, queue by A's tag, raw `tags` update / delete), `tests/db/migration-guard.test.ts` (no `security definer`).

### 6.5 Per-rollout-phase notes

(Appended by each phase on completion.)

**Phase 1 — SQL data contract** (`context/archive/2026-12-26-testing-sql-data-contract/`)

- Covered: set acceptance through schema → `toAcceptSetItems` → `accept_proposal_set` (cards, tags, one outcome row per proposal, rollback on an unknown outcome), the quality rate from `proposal_outcome_stats` vs the PRD formula (lesson / manual split, 30-day window, per model, word selection), and the raw shapes of both RPCs (risks #1, #2, #6).
- Pinned current behaviour: a word repeated in one set merges into the first card but writes two outcome rows, so it counts twice in the rate; an accepted `inCollection` item is always `accepted_unchanged`.
- Observation (not fixed): the `proposal_outcomes` insert-own policy lets a signed-in user insert their own outcome rows directly, including backdated ones; the suite relies on this for `insertBackdatedOutcome`.

**Phase 2 — Review queue and scheduling** (`context/archive/2026-12-26-testing-review-queue-scheduling/`)

- Covered (risk #3): the due boundary (±1 minute against the DB clock), order among due cards and ahead of new cards, the general limit with a surplus of eligible cards, an unknown tag → empty list, "Opanowane" undo on a reviewed card (back in general only if its stored `due` has passed; `due` / `reps` unchanged), a real rating through the scheduler leaving the queue and coming back when due, and the raw shape of `review_queue` in `rpc-contract.test.ts`.
- Pinned current behaviour: the session limit also applies to a tag review (FR-010 names it for general mode only).
- Left in place: the `check-rls` S-06 steps (overdue before new, mastered / not-yet-due absent from general, tag order, limit 0 / 101 → `22023`, master / un-master of a never-reviewed card) stay in `scripts/check-rls.mjs`; the DB suite covers only the gaps.

**Phase 3 — Ownership by id** (`context/archive/2026-12-26-testing-ownership-by-id/`)

- Covered (risk #4): user B on user A's ids through the service layer for read, edit, delete, tag add, tag remove, rate (with and without a state row), "Opanowane" on a never-reviewed card and its undo on a mastered card; each row proves parity with a random uuid, unchanged snapshots of both users and A's own working call. Also: the review queue for A's tag equals the one for a random tag (empty), B's raw `tags` update / delete by A's id touch 0 rows, and a static guard that no migration declares `security definer`.
- Pinned current behaviour: removing a tag link B cannot see resolves without error (the route answers 204), and A's link stays.
- Left in place: the `check-rls` cross-user steps (raw select / update / delete, cross-user links, `add_flashcard_tag`, tag-link delete, `record_review` / `set_flashcard_mastered` on a card with a state row, `review_queue` with A's tag, direct `review_states` / `review_log` writes, the anon checks) stay in `scripts/check-rls.mjs`; the DB suite covers the gaps and the service path.

**Phase 4 — Generation guards** (`context/archive/2026-12-27-testing-generation-guards/`)

- Covered (risk #7): recorded responses from all three models are read in full; a cut-off, filtered, failed, fenced or wrongly shaped response, or one with only malformed items, is rejected; single malformed items are dropped and counted (`invalid`); the failure bodies carry no proposals; a malformed answer stores nothing.
- Covered (risk #5): words rejected as known or too easy do not return, also in a different case or spacing and after a later "Błędne" (one exception below); "Błędne" words may return; a manual add works and does not lift the skip; a failed lookup keeps every proposal and says so (`knownLookup`).
- Fixed on the way: a list of only malformed items was reported as "no words found", and valid JSON with a failed end reason was accepted.
- Pinned current behaviour: a proposal edited before a known rejection suppresses the word the AI proposed; an unknown or missing end reason is accepted.
- Found, not fixed: `give up` and `give  up` (two spaces) in one response count as different words; a word with both a double quote and a comma is missed by the known-words lookup (the client library does not escape the quote); inflected forms ("wilting" / "wilt") are not matched.

### 6.6 Adding an E2E test

- **When**: only when the failure exists only in the rendered UI or in browser state, or needs several real boundaries at once (sign-in, routing, API, DB). If a DB or unit test can show it, write that one instead. One test per risk, one test per file.
- **Where and run**: `tests/e2e/<name>.spec.ts`, `npx playwright test tests/e2e/<name>.spec.ts`. Setup is in `README.md` ("E2E tests"); CI runs the suite in the `e2e` job.
- **Sign-in**: specs start signed in as the shared test user (`auth.setup.ts`). Never sign that user out.
- **Real and mocked**: auth, API and database are real. Only OpenRouter is mocked: `OPENROUTER_BASE_URL`, set only in the E2E build, points the app at `tests/e2e/mocks/openrouter-mock.ts`, which proposes every lesson word that starts with `e2e`. It answers other AI calls (word fill, page transcription) with 503; extend it when a test needs them.
- **Data**: put a unique run id in every word and tag, and delete the rows in `afterEach` with `connectLocalDb().deleteRun(runId)` (`tests/e2e/local-db.ts`). It uses the local stack's admin key, because users cannot delete their `proposal_outcomes`. Never use that key in `src/` or to check a result.
- **Break-check**: undo the protected behaviour in `src/`, see the test go red on the assertion for the risk, restore it.
- **Reference tests**: `tests/e2e/lesson-draft-survives-reload.spec.ts` (risk #1: a correction and a rejection made before a reload decide what is saved), `tests/e2e/seed.spec.ts` (a signed-out visitor to a protected page gets the sign-in form).

## 7. What We Deliberately Don't Test

- **Visual snapshots of the landing page and dashboard** — they break constantly and catch nothing. Re-evaluate if a visual regression reaches production unnoticed. (Source: Phase 2 interview Q5.)
- **UI island states via automated tests** — covered by the `/dev/*-states` kitchen-sink pages and `check:ui-literals`. Re-evaluate if a state regression ships. (Source: challenger pass.)
- **Generation latency (< 60 s)** — measured by the generation measurement script and runtime logs, not asserted in tests. (Source: challenger pass.)

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-12-26
- Stack versions last verified: 2026-12-26
- AI-native tool references last verified: 2026-12-26

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive,
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.
