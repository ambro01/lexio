# Ownership by Id Test Suite Implementation Plan

## Overview

This is rollout Phase 3 of `context/foundation/test-plan.md`, covering Risk #4: a signed-in user reads, edits, deletes,
rates or marks "Opanowane" another user's card by passing its id. The plan adds a Vitest DB suite with two users. It
proves that every id-based operation the app offers behaves for user B on A's id **exactly as it does on an id nobody
owns**, and that A's and B's data are unchanged afterwards. It also adds a static guard that no migration declares a
`security definer` function, which is the one structural property keeping every RPC under RLS. The work is tests only:
no change to `src/` or `supabase/migrations/`.

## Current State Analysis

- Ownership is enforced in Postgres alone (research Summary §1–2). Every id-taking route builds a cookie-session,
  anon-key client (`src/lib/supabase.ts:6-10`). All 12 function declarations in `supabase/migrations/` are
  `security invoker`. The 3 writing RPCs start with an RLS-filtered visibility check that raises `P0002`
  (`20261111214624_flashcard_tag_edit.sql:37-40`, `20261113200854_review_session.sql:264-267`, `:337-340`).
  Composite ownership foreign keys tie `flashcard_tags`, `review_states` and `review_log` to the card owner.
- `scripts/check-rls.mjs` (CI, `.github/workflows/ci.yml:55`) already proves with raw PostgREST/RPC calls that B is
  denied on A's card for:
  - select, update and delete (`:181-203`, `:751`)
  - cross-user links (`:220-228`)
  - `add_flashcard_tag` (`:672`) and tag-link delete (`:717`)
  - `record_review` and `set_flashcard_mastered(true)` on a card **with** a state row (`:1069`)
  - `review_queue` with A's tag (`:1089`)
  - direct `review_states` / `review_log` writes (`:1099`)
- Gaps (research Summary §4):
  1. `setMastered` by B on A's **never-reviewed** card (no state row) and un-mastering A's mastered card.
  2. B `update` / `delete` of A's **tag** rows by id.
  3. No `security definer` guard.
  4. No B-vs-A pass through the service layer the routes call.
  5. No parity check between "A's id" and "an id nobody owns".
- Harness: `tests/db/support.ts` provides `signUpUser`, `acceptBody`/`lessonBody`/`proposal`/`acceptedItem`,
  `cardIdsByWord`, `tagIdByName`, `stateRow`, `logCount`, `writeHandMadeState` and `queueIds`.
  `vitest.db.config.ts` includes `tests/db/**/*.test.ts` and runs files sequentially. The support module throws at
  import when `SUPABASE_URL`/`SUPABASE_KEY` are missing (`tests/db/support.ts:14-25`).

## Desired End State

`npm run test:db` includes `tests/db/ownership.test.ts` and `tests/db/migration-guard.test.ts`, and both are green in
the CI `smoke` job on a from-zero DB. For each of the 9 id-based service operations, the suite shows four things:

- (a) A's own call on A's id succeeds, so the fixture is real.
- (b) B's call on A's id gives the same outcome as B's call on a random uuid.
- (c) A's snapshot is unchanged.
- (d) B's snapshot is unchanged.

B's direct `tags` update and delete by A's tag id affect 0 rows, exactly as on a random id. Any `security definer` in
a migration fails the guard. `test-plan.md` §6.4 describes the two-user ownership-denial pattern, §6.5 has a Phase 3
note and §3 row 3 reads `complete`.

### Key Discoveries:

- The service layer is where the user-visible outcome is decided. `P0002` / no row → `FlashcardNotFoundError`
  (`src/lib/services/review.service.ts:34-36`, `src/lib/services/flashcards.service.ts:240-242`, `:251-253`,
  `:270-271`) → 404 in the route.
- `removeFlashcardTag` resolves with no error when 0 rows are deleted (`flashcards.service.ts:287-292`; route
  contract `src/pages/api/flashcards/[id]/tags/[tagId].ts:19`). The oracle for it is "resolves, and A's link is still
  there", not a denial.
- `updateFlashcard` with an empty patch takes the read path `select().eq("id")` (`flashcards.service.ts:229-231`).
  It is a read-by-id the route cannot reach because the route schema requires full content
  (`src/lib/collection.ts:19`), but the service can. The suite covers it as the "read" operation.
- `rateCard` reads `review_states` first (B sees `null`), then calls `record_review` with
  `p_expected_reps = null` (`review.service.ts:104-122`). If the visibility check were dropped, B would get a `23503` →
  `FlashcardStoreError` for A's card versus `P0002` → `FlashcardNotFoundError` for a random id. The parity assertion
  catches that existence leak where "A unchanged" alone does not (research, "DB functions" section).
- `tags` has update and delete policies (`20261110210825_flashcard_data_contract.sql:109-116`). Deleting a tag
  cascades its links (`:47-48`). The app has no route for it, but PostgREST exposes it to any signed-in user.

## What We're NOT Doing

- No Astro route-handler tests. Routes are thin pass-throughs with no ownership logic (research Summary §5).
- No catalog (`pg_proc`) query and no new CI step or DB connection string. The guard is a static scan (plan
  decision).
- No change to `scripts/check-rls.mjs`. Its cross-user steps stay. This suite covers only the gaps and the service
  path (Phase 2 precedent, test-plan §6.5).
- No tests for the signed-out user. `check-rls` already covers anon, and execute is revoked from `anon` for every RPC.
- No fix of anything found. A failing assertion means a real leak: stop and report, do not adjust the expectation.
- No list endpoints (`listFlashcards`, `listTags`, `suggestTags`), word-keyed RPCs (`save_flashcard`,
  `accept_proposal_set`), profiles or stats. None of them take an id; RLS-filtered selects are already covered in
  `check-rls`.

## Implementation Approach

The oracle is the PRD: "a user never sees another user's flashcards, tags or statistics" (`prd.md:133`), and each user
"sees and edits only their own" (`prd.md:149`). Two expectations follow from it without reading the implementation:

- B cannot tell A's card from one that does not exist, so B's result for A's id equals B's result for
  `crypto.randomUUID()`.
- A's rows read back by A equal their values before the attack.

Because the expected value is "same as a random id", the suite never hard-codes an implementation detail such as
`P0002`. Comparing outcomes by error class (or resolved value) keeps it independent of SQL error codes while still
being exact.

Per operation, a positive control (A's own call succeeds) proves the fixture id is real. Without it, a typo'd id
would make every denial assertion pass vacuously. Snapshots of both users catch writes that land on the wrong side.

## Critical Implementation Details

- **Order within each row:** take the snapshots, run B on A's id, run B on a random id, take the snapshots again, and
  only then run A's positive control (on a separate fixture card where the control is destructive or changes state).
  A control that runs first would change A's snapshot.
- **Fixtures per destructive operation:** delete, master and rate change A's data in the control step. Give each
  operation its own card from one `acceptBody` call in `beforeAll`, so rows stay independent and the test order does
  not matter.

## Phase 1: Migration guard — no `security definer`

### Overview

A static test that fails when any migration declares or alters a function to `security definer`.

### Changes Required:

#### 1. Guard test

**File**: `tests/db/migration-guard.test.ts` (new)

**Intent**: Prevent the single change that would put an RPC outside RLS and silently make every two-user test
irrelevant for that function (research "Architecture Insights"). It runs in the DB suite job, but it must not import
`tests/db/support.ts`, so that it needs no Supabase env.

**Contract**:

- It reads every `supabase/migrations/*.sql` and strips `--` line comments and `/* */` block comments.
- It asserts:
  - (1) at least 1 file was read and at least 1 `create [or replace] function` was found, so a wrong path cannot
    pass vacuously;
  - (2) no remaining text matches `security\s+definer` (case-insensitive, so `alter function … security definer` is
    covered).
- On failure the message names the file.
- Stripping comments matters: migration headers mention "security invoker" in prose (e.g.
  `20261113200854_review_session.sql:164`), and a future comment could mention "definer".

### Success Criteria:

#### Automated Verification:

- `npm run test:db` passes with `migration-guard.test.ts` included
- `npm run lint` and `npx astro check` pass

#### Manual Verification:

- Red check: appending `security definer` to a scratch copy of one migration's function header (local only, reverted)
  makes the guard fail and name that file, and putting it in a `--` comment does not

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 2.

---

## Phase 2: Two-user ownership suite

### Overview

`tests/db/ownership.test.ts`: user A owns a fixture set and user B attacks it by id through the service layer. Each
operation is one `it.each` row.

### Changes Required:

#### 1. Fixture and snapshot helpers

**File**: `tests/db/ownership.test.ts` (new); `tests/db/support.ts` only if a helper is generic enough to reuse

**Intent**: A builds, in `beforeAll`:

- a tagged card for read and edit;
- one card each for delete, tag-add and tag-remove (with a link);
- a never-reviewed card (no state row);
- a reviewed card (rated once through `rateCard`);
- a mastered card (reviewed, then `setMastered(true)`).

B signs up separately and saves one card and tag of its own, so B's snapshot is non-empty.

**Contract**: `snapshot(user)` returns every row the user can see in `flashcards`, `tags`, `flashcard_tags`,
`review_states`, plus the `review_log` count, in deterministic order. Equality is deep `toEqual`. Fixture ids come from
`cardIdsByWord` / `tagIdByName`. Words follow the PRD vocabulary as in the other `tests/db` files.

#### 2. Service-layer parity table

**File**: `tests/db/ownership.test.ts`

**Intent**: One `it.each` row per id-based operation. For each row, B on A's id has the same outcome as B on a random
uuid, both snapshots are unchanged, and A's own call on that id succeeds. This catches a dropped visibility check, a
`security definer` rewrite, a policy loosened to `true`, or a route-side change to an admin client that the service
would carry.

**Contract**: The outcome is normalised to `{ ok: true, value }` or `{ ok: false, errorClass: error.constructor.name }`.

| #   | Operation (service call)                            | A's fixture                        | Expected for B (= random id)               | A's control             |
| --- | --------------------------------------------------- | ---------------------------------- | ------------------------------------------ | ----------------------- |
| 1   | read: `updateFlashcard(id, {})`                     | tagged card                        | `FlashcardNotFoundError`                   | returns the card        |
| 2   | edit: `updateFlashcard(id, full content)`           | tagged card                        | `FlashcardNotFoundError`                   | returns the edited card |
| 3   | delete: `deleteFlashcard(id)`                       | delete card                        | `FlashcardNotFoundError`                   | resolves                |
| 4   | tag add: `addFlashcardTag(id, "B tag")`             | tag-add card                       | `FlashcardNotFoundError`; B has no new tag | `linked: true`          |
| 5   | tag remove: `removeFlashcardTag(id, A's tagId)`     | tag-remove card                    | resolves (no-op)                           | resolves, link gone     |
| 6   | rate (no state row): `rateCard(id, "good", now)`    | never-reviewed card                | `FlashcardNotFoundError`                   | resolves                |
| 7   | rate (state row): `rateCard(id, "good", now)`       | reviewed card                      | `FlashcardNotFoundError`                   | resolves                |
| 8   | master (no state row): `setMastered(id, true, now)` | never-reviewed card (separate one) | `FlashcardNotFoundError`                   | resolves                |
| 9   | un-master: `setMastered(id, false, now)`            | mastered card                      | `FlashcardNotFoundError`                   | resolves                |

Row 5 additionally asserts that A's link is still present after B's call. That property comes from the snapshot, which
makes the no-op provable rather than assumed.

Edge cases deliberately in the table: no state row vs state row (rows 6/7, 8/9), the read path vs the write path
(rows 1/2), and the operation that must succeed silently (row 5).

#### 3. Queue and tag-by-id checks

**File**: `tests/db/ownership.test.ts`

**Intent**: Cover the two remaining id inputs.

- `loadReviewQueue(B, { tagId: A's tag, limit: 100 })` returns `[]`, equal to the result for a random tag id. This is
  parity, not just emptiness.
- B's raw `from("tags").update({ name }).eq("id", A's tag)` and `.delete().eq("id", A's tag)` each return 0 rows,
  identical to a random id. A's tag name and links are unchanged (gap 2; no service exists for these operations, so
  they are raw by necessity).

**Contract**: The same snapshot equality as in change 2.

### Success Criteria:

#### Automated Verification:

- `npm run test:db` passes with `ownership.test.ts` included (all 9 parity rows plus the queue and tag checks)
- `npm run check:rls` still passes (unchanged)
- `npm run lint` and `npx astro check` pass

#### Manual Verification:

- Red check on a local stack: remove the visibility check from `set_flashcard_mastered` in a scratch migration
  (`npx supabase db reset`, local only, reverted). Rows 8 and 9 fail on parity, not on "A unchanged".
- Red check: replace the tag-add card id in row 4 with a random uuid. The positive control fails, proving the control
  is not vacuous.

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 3.

---

## Phase 3: Cookbook and plan sync

### Overview

Write the shipped pattern into `test-plan.md` and close the rollout row.

### Changes Required:

#### 1. Cookbook §6.4

**File**: `context/foundation/test-plan.md`

**Intent**: Replace the "TBD" in §6.4 with the two-user ownership-denial pattern, so a new id-based endpoint or DB
function gets a row in `ownership.test.ts`.

**Contract**: The section covers:

- where the test goes and how to run it;
- the two-user setup (A's fixture, B with data of its own);
- the four assertions per row (A's control, parity with a random uuid, A's snapshot, B's snapshot);
- "a no-op is allowed only where the route documents it";
- "never assert only the signed-out user";
- "a new RPC must be `security invoker`; the migration guard enforces it".

It names `tests/db/ownership.test.ts` and `tests/db/migration-guard.test.ts` as reference tests.

#### 2. §6.5 note and §3 status

**File**: `context/foundation/test-plan.md`

**Intent**:

- §6.5 Phase 3 note: what is covered, what was left in `check-rls`, and any pinned behaviour (the 204 no-op on
  tag-link removal).
- §3 row 3 Status → `complete`.

**Contract**: The note follows the Phase 1 and Phase 2 note shape in §6.5.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes (markdown is not linted, but the run must stay green)

#### Manual Verification:

- §6.4 reads as a usable recipe without opening the plan, and §3 row 3 reads `complete`

---

## Testing Strategy

### Integration Tests:

- Two-user parity through the service layer for 9 operations; queue-by-tag parity; raw tag update/delete parity.
- Static migration guard (runs with the DB suite, needs no DB).

### Manual Testing Steps:

1. Sabotage the guard with `security definer` in a scratch migration: red. In a comment: green.
2. Sabotage a visibility check: the parity rows go red.
3. Swap a fixture id: the positive control goes red.

## Performance Considerations

Two sign-ups and about 15 service calls add a few seconds to `test:db`. Files run sequentially, which keeps the suite
under the local auth sign-up rate limit (`vitest.db.config.ts`).

## References

- Research: `context/changes/testing-ownership-by-id/research.md`
- Test plan: `context/foundation/test-plan.md` §2 (Risk #4 and its guidance), §6.2 (harness), §6.4
- Existing cross-user checks: `scripts/check-rls.mjs:171-230`, `:672-765`, `:1060-1145`
- Harness: `tests/db/support.ts`, `vitest.db.config.ts`
- Similar suite: `tests/db/review-queue.test.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Migration guard — no security definer

#### Automated

- [x] 1.1 `npm run test:db` passes with `migration-guard.test.ts` included — 72a03f8
- [x] 1.2 `npm run lint` and `npx astro check` pass — 72a03f8

#### Manual

- [x] 1.3 Red check: `security definer` in a scratch migration fails the guard naming the file; in a comment it does not — 72a03f8

### Phase 2: Two-user ownership suite

#### Automated

- [x] 2.1 `npm run test:db` passes with `ownership.test.ts` included (9 parity rows plus queue and tag checks) — df1148d
- [x] 2.2 `npm run check:rls` still passes (unchanged) — df1148d
- [x] 2.3 `npm run lint` and `npx astro check` pass — df1148d

#### Manual

- [x] 2.4 Red check: removing the `set_flashcard_mastered` visibility check fails rows 8–9 on parity — df1148d
- [x] 2.5 Red check: swapping the row 4 fixture id for a random uuid fails the positive control — df1148d

### Phase 3: Cookbook and plan sync

#### Automated

- [x] 3.1 `npm run lint` passes — 0b4d089

#### Manual

- [x] 3.2 §6.4 reads as a usable recipe without the plan, and §3 row 3 reads `complete` — 0b4d089
