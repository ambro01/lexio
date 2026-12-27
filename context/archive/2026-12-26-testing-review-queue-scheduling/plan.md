# Review Queue and Scheduling Test Suite Implementation Plan

## Overview

Rollout Phase 2 of `context/foundation/test-plan.md` (Risk #3: review shows the wrong cards). Add a Vitest DB suite
that proves, on a from-zero local Supabase, the queue facets the existing `check-rls` S-06 steps leave open — above
all that a **real** rating (TS scheduler → `record_review`) changes which review a card appears in — plus a raw-shape
contract for `review_queue` and the §6.3 cookbook pattern for time-dependent rules. Test-only: no change to `src/` or
`supabase/migrations/`.

## Current State Analysis

- Selection lives in one SQL function, `review_queue`, which compares `due` against the **database** clock
  (`supabase/migrations/20261113200854_review_session.sql:206-226`). Fake timers cannot reach it.
- The TS side is clock-pure: `rateCard(client, id, rating, now)` and `setMastered(client, id, mastered, now)` take
  `now` (`src/lib/services/review.service.ts:98-143`). `rateCard` always uses the fuzzed production scheduler
  (`src/lib/review/scheduler.ts:122`).
- `scripts/check-rls.mjs:1004-1042` (CI, `ci.yml:55`) already proves with hand-made states: overdue before new in
  general; mastered and not-yet-due absent from general; tag queue keeps the mastered card in due → new → not-yet-due
  order; limit 0/101 → 22023; master/un-master of a never-reviewed card.
- Not proven anywhere (research §3–4): real scheduler output feeding the queue; un-mastering a **reviewed** card;
  the limit with a known surplus of eligible cards (general and tag); order among several due cards; ±1 minute
  boundaries; unknown tag → empty list. `rpc-contract.test.ts` has no `review_queue` shape check although the service
  relies on `due`/`state` being null for a card without a state row (`review.service.ts:47-58,68`).
- Harness: `tests/db/support.ts` (fresh user per file, anon-key clients, `acceptBody` creates tagged cards),
  `vitest.db.config.ts` (sequential files, 30 s timeouts), cookbook `test-plan.md` §6.2.

## Desired End State

`npm run test:db` includes `tests/db/review-queue.test.ts` and a `review_queue` block in `rpc-contract.test.ts`, both
green in the CI `smoke` job on a from-zero DB. Each test names one PRD/decision rule (FR-010, FR-011, S-06 decisions)
and fails on a distinct regression. `test-plan.md` §6.3 describes how to test a time-dependent rule against the DB
clock, §6.5 has a Phase 2 note, and §3 row 2 reads `complete`.

### Key Discoveries:

- `review_queue` general predicate: `rs.mastered_at is null and (rs.flashcard_id is null or rs.state = 0 or rs.due <= now())` (`migration:207-209`); order buckets due → new → rest, then `due`, `created_at`, `id` (`:217-225`).
- `set_flashcard_mastered` changes only `mastered_at` on an existing row (`migration:350-351`); un-mastering returns a reviewed card to general review only if its stored `due` has passed.
- `rateCard` with a `now` far in the past produces a `due` that is already past for the DB clock — a deterministic way to make a really-rated card due without waiting.
- Cards accepted in one `acceptBody` call share a transaction timestamp, so "new by `created_at`" ties fall back to random-uuid `id` order (`migration:224-225`).
- Phase 1 pinned-behaviour convention: `test-plan.md` §6.5 ("Pinned current behaviour").

## What We're NOT Doing

- Not changing or moving the `check-rls` S-06 steps (decision: keep, add gaps only; Phase 3 owns that script's isolation work).
- No changes to `src/`, the migrations, the scheduler or the endpoints; no injectable scheduler for `rateCard`.
- No exact FSRS interval assertions in the DB suite (fuzz is on; intervals are library behaviour already unit-tested in `scheduler.test.ts`).
- No fake timers in `tests/db/`; no new unit tests (no TS "is due" logic exists).
- No tests for concurrency (impl-review F1/F3/F7 accepted risks), cross-user access (Phase 3), endpoints/HTTP, or UI.
- No "weaker cards appear more often" assertion beyond "earlier `due` first".
- No Stryker run (the rule under test is SQL).

## Implementation Approach

Reuse the Phase 1 harness. Time is handled by **placing history relative to the DB clock with margins** (≥ 1 minute),
never by freezing time: hand-made states written through `record_review` for boundary/ordering cases, and `rateCard`
with a chosen `now` for the real scheduler seam. Expected values are literals from FR-010/FR-011 and the S-06
decisions (`context/archive/2026-11-13-spaced-review-session/plan.md:62-66,140-143`), never computed with production
helpers. Card ids are read back by word.

## Critical Implementation Details

- **Ties among new cards:** to assert order among new cards, create them in separate `acceptBody` calls; otherwise assert them as a set.
- **Clock margins:** the Node test process and the DB share the local machine clock; keep every boundary margin ≥ 1 minute so skew and test duration cannot flip a result.

## Phase 1: Review helpers + `review_queue` raw shape

### Overview

Give the suite review-specific helpers and pin the raw shape of the RPC the review service and dashboard read.

### Changes Required:

#### 1. Review helpers

**File**: `tests/db/support.ts`

**Intent**: Add helpers so tests describe card history in rule terms (due in the past/future by a margin, state,
mastered) instead of raw JSON, keeping the one direct-state-write exception in one place.

**Contract**:

- `cardIdsByWord(client): Promise<Map<string, string>>` — the user's card ids keyed by word (RLS select-own).
- `writeHandMadeState(client, cardId, { dueOffsetMs, state = 2, reps = 1 }): Promise<void>` — TEST-ONLY: first state
  write for a card via `record_review` with `p_expected_reps = null` and a hand-made `p_state` (`due = Date.now() +
dueOffsetMs`, `last_review` in the past), mirroring `check-rls.mjs:821-834`. Document it like
  `insertBackdatedOutcome` (never copy into `src/`). Throws with the SQLSTATE on error.
- `queueIds(client, { tagId?, limit }): Promise<string[]>` — ids from `loadReviewQueue`, in order.
- `tagIdByName(client, name): Promise<string>` — the user's tag id.
- `stateRow(client, cardId)` — the stored `review_states` row or null; `logCount(client, cardId)` — its `review_log` rows.

#### 2. `review_queue` raw shape

**File**: `tests/db/rpc-contract.test.ts`

**Intent**: Catch migration drift in the columns `toReviewCard` depends on, as cookbook §6.2 requires for an RPC the
app reads.

**Contract**: New `describe("review_queue")`, own user. Raw call `client.rpc("review_queue", { p_limit: 10 })
.overrideTypes<RawRow[], { merge: false }>()` with one never-reviewed card and one card with a state row. Assert per
row the exact key set `{ id, word, translation, additional_meanings, example_sentence, cefr, due, state, mastered }`;
for the never-reviewed card `due === null`, `state === null`, `mastered === false`; for the reviewed card `due` a
parsable timestamp string, `state` a number, `mastered` a boolean. Expected keys come from
`docs/reference/contract-surfaces.md` (`review_queue` row).

### Success Criteria:

#### Automated Verification:

- `npm run test:db` passes against a freshly reset local stack (`npx supabase db reset` first), including the new `review_queue` contract test
- `npm test` passes and lists no file under `tests/db/`
- `npm run lint` and `npx astro check` pass with the changed files

#### Manual Verification:

- Temporarily removing `mastered` from the expected key set makes the contract test fail with a readable message, then revert

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual
confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Queue and rating behaviour suite

### Overview

`tests/db/review-queue.test.ts`: one test per rule, each with at least one edge case, going through `loadReviewQueue`,
`rateCard` and `setMastered` the way the endpoints do.

### Changes Required:

#### 1. Review queue test

**File**: `tests/db/review-queue.test.ts` (new)

**Intent**: Prove FR-010 / FR-011 selection, limit and rescheduling rules against the DB clock, covering only what
`check-rls` does not.

**Contract**: One user per file (`signUpUser("review-queue")` in `beforeAll`); each `describe` creates its own cards
with a unique tag via `acceptBody(lessonBody(tag, …))`. Tests (oracle in brackets):

1. **Due boundary** [S-06: due means `due <= now()`]: a card with `dueOffsetMs = −1 min` is in the general queue; a
   card with `+1 min` is not; both are in the tag queue.
2. **Due order** [FR-010 / S-06 order]: due cards at −3 d, −2 d, −1 h come back in that order, ahead of a new card.
3. **General limit with surplus** [FR-010]: 2 due + 3 new eligible, limit 3 → exactly 3 ids: the 2 due cards (by due)
   then 1 new card. Limit 100 → all 5 (proves eligibility, unlike `check-rls`).
4. **Tag limit — pinned current behaviour** [UI choice beyond FR-010]: a tag with 4 cards, limit 2 → exactly 2. Comment
   states this is pinned current behaviour, not a PRD rule.
5. **Unknown tag** [`session.ts` contract: unknown or another user's tag → empty list]: random uuid tag → `[]`.
6. **"Opanowane" undo on a reviewed card** [FR-011]: overdue reviewed card → `setMastered(true)` → absent from general,
   present in tag with `mastered: true` → `setMastered(false)` → back in general; `stateRow` `due`/`reps` unchanged
   throughout. Edge: a reviewed card with `due` in the future that is un-mastered stays absent from general.
7. **Real rating leaves the queue** [FR-011: a rating reschedules]: a new card (in general) rated
   `rateCard(…, "good", new Date())` → absent from general, still present in tag; stored `due` later than the rating
   time; `isNew === false` in the tag queue; one `review_log` row.
8. **Real rating comes back when due** [FR-011 / FR-010: due cards come back]: a new card rated
   `rateCard(…, "again", now − 60 d)` → present in general in the due bucket (before a new card), `isNew === false`.
   Rated again with `"good"` at `new Date()` → stored `due` moved later than the previous one and the card leaves general;
   `logCount === 2`.
   _Addendum (2026-12-27, impl-review F1):_ the shipped test rates at `now − 30 min`, not `now − 60 d`, so the due
   falls within the last hour and the planned `interval '1 hour'` mutation makes it fail.

Assertions compare ids/flags/relative times; no exact intervals, no value computed with a production helper.

### Success Criteria:

#### Automated Verification:

- `npm run test:db` passes against a freshly reset local stack, including all 8 review-queue tests
- `npm run test:db` passes twice in a row on the same stack (no dependence on leftover data)
- `npm run lint` and `npx astro check` pass with the new file

#### Manual Verification:

- Mutation check: temporarily change `rs.due <= now()` to `rs.due < now() - interval '1 hour'` in a local copy of `review_queue` (apply with `npx supabase db reset`), confirm tests 1 and 8 fail; revert and reset
- Mutation check: temporarily drop `rs.mastered_at is null` from the general branch, confirm test 6 fails; revert and reset

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual
confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Cookbook + plan sync

### Overview

Record the pattern so the next time-dependent test follows it, and close the rollout row.

### Changes Required:

#### 1. Test plan updates

**File**: `context/foundation/test-plan.md`

**Intent**: Replace the §6.3 TBD with the pattern this phase established, add the Phase 2 note and mark the phase
complete.

**Contract**:

- §6.3: where (`tests/db/<area>.test.ts`); time rule = place history relative to the DB clock with ≥ 1 minute
  margins; never fake timers in the DB suite; `rateCard`/`setMastered` take `now` (past `now` = already-due card);
  hand-made states only through `writeHandMadeState`; relational assertions under fuzz; reference test
  `tests/db/review-queue.test.ts`.
- §6.5: "Phase 2 — Review queue and scheduling" note: covered facets, pinned tag-mode limit, the existing `check-rls`
  S-06 coverage left in place.
- §3 row 2 Status → `complete`.
- §6.2 reference tests list: add `review-queue.test.ts`.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes (no doc lint regressions)

#### Manual Verification:

- §6.3 can be followed by someone new to write a "due tomorrow" test without reading this plan

---

## Testing Strategy

### Unit Tests:

- None added; `scheduler.test.ts`, `session.test.ts`, `requests.test.ts` already cover rating order, limit parsing and in-session queue.

### Integration Tests:

- `tests/db/review-queue.test.ts` (8 tests above) and the `review_queue` raw-shape test in `rpc-contract.test.ts`.

### Manual Testing Steps:

1. The two mutation checks in Phase 2.
2. The key-set mutation in Phase 1.

## Performance Considerations

Two new files add a few sign-ups and RPC calls; runs sequentially within the existing 30 s per-test timeout.

## Migration Notes

None — no schema change.

## References

- Research: `context/changes/testing-review-queue-scheduling/research.md`
- Phase 1 suite: `tests/db/proposal-set.test.ts`, `tests/db/rpc-contract.test.ts`, `tests/db/support.ts`
- Existing S-06 checks: `scripts/check-rls.mjs:814-1086`
- Queue SQL: `supabase/migrations/20261113200854_review_session.sql:167-353`
- Decisions: `context/archive/2026-11-13-spaced-review-session/plan.md:62-66,140-143`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Review helpers + review_queue raw shape

#### Automated

- [x] 1.1 `npm run test:db` passes against a freshly reset local stack (`npx supabase db reset` first), including the new `review_queue` contract test — f6a48c4
- [x] 1.2 `npm test` passes and lists no file under `tests/db/` — f6a48c4
- [x] 1.3 `npm run lint` and `npx astro check` pass with the changed files — f6a48c4

#### Manual

- [x] 1.4 Temporarily removing `mastered` from the expected key set makes the contract test fail with a readable message, then revert — f6a48c4

### Phase 2: Queue and rating behaviour suite

#### Automated

- [x] 2.1 `npm run test:db` passes against a freshly reset local stack, including all 8 review-queue tests — 4778ed1
- [x] 2.2 `npm run test:db` passes twice in a row on the same stack (no dependence on leftover data) — 4778ed1
- [x] 2.3 `npm run lint` and `npx astro check` pass with the new file — 4778ed1

#### Manual

- [x] 2.4 Mutation check: temporarily change `rs.due <= now()` to `rs.due < now() - interval '1 hour'` in a local copy of `review_queue` (apply with `npx supabase db reset`), confirm tests 1 and 8 fail; revert and reset — 4778ed1
- [x] 2.5 Mutation check: temporarily drop `rs.mastered_at is null` from the general branch, confirm test 6 fails; revert and reset — 4778ed1

### Phase 3: Cookbook + plan sync

#### Automated

- [x] 3.1 `npm run lint` passes (no doc lint regressions) — dd1f66a

#### Manual

- [x] 3.2 §6.3 can be followed by someone new to write a "due tomorrow" test without reading this plan — dd1f66a
