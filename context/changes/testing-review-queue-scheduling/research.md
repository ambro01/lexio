---
date: 2026-12-26T21:08:21Z
researcher: Claude (Opus 5.5) for Rafal A
git_commit: cb8f144
branch: master
repository: lexio
topic: "Test rollout Phase 2 — review queue and scheduling (Risk #3)"
tags: [research, testing, review, review_queue, record_review, set_flashcard_mastered, fsrs, time]
status: complete
last_updated: 2026-12-26
last_updated_by: Claude (Opus 5.5)
---

# Research: Test rollout Phase 2 — review queue and scheduling (Risk #3)

**Date**: 2026-12-26T21:08:21Z
**Researcher**: Claude (Opus 5.5) for Rafal A
**Git Commit**: cb8f144 (working tree has uncommitted `context/` edits only)
**Branch**: master
**Repository**: lexio

## Research Question

Ground Phase 2 of `context/foundation/test-plan.md` §3 ("Review queue and scheduling"), Risk #3: review shows the
wrong cards — due cards do not come back, "Opanowane" cards appear in general review or vanish from tag review, the
session limit is ignored, or a rating does not reschedule the card. Verify (not accept) the §2 response guidance:
"with a fixed clock and card history a due card appears, a mastered card is absent from general but present in tag
review, the limit holds, a rating moves the due date"; challenge "the scheduler library is correct, so the queue is
too"; avoid the wall clock and happy-path-only tests. Derive the oracle from the PRD.

## Summary

1. **The whole selection rule lives in one SQL function, `review_queue`, and it reads the database clock
   (`now()`)** (`supabase/migrations/20261113200854_review_session.sql:206-226`). No TypeScript predicate decides
   "due". So the guidance's "fixed clock" cannot be injected at the layer that matters: a DB test must place `due`
   _relative to the DB's now_ with a safe margin, not freeze time. The TypeScript side is already clock-pure:
   `rateCard`/`setMastered` take `now` as a parameter (`src/lib/services/review.service.ts:98-103,129-134`) and
   only the endpoints pass `new Date()` (`src/pages/api/review/rate.ts:205`, `.../[id]/mastered.ts:366`).
2. **Most of the queue rules are already tested in CI — but in `scripts/check-rls.mjs`, not in `tests/db/`.** The
   S-06 section (`scripts/check-rls.mjs:814-1086`, run in CI at `.github/workflows/ci.yml:55`) checks: overdue card
   first then new cards, mastered and not-yet-due absent from general, limit 3 respected, tag queue includes the
   mastered card in due → new → not-yet-due order, limit 0/101 → 22023, master/un-master of a new card, stale
   `reps` → 40001. The test plan §4/§5 does not name these as Risk #3 coverage; the Phase 2 plan must build on them,
   not duplicate them.
3. **The real uncovered seam is exactly the one the guidance says to challenge.** Every existing queue check writes
   states as hand-made JSON (`scripts/check-rls.mjs:821-834`, comment at `:815`), and `review.service.test.ts`
   stubs the client. Nothing runs _real scheduler output_ (`rateCard` → `toReviewStateRow` → `record_review`)
   followed by _the real queue_ (`review_queue`). "A rating moves the due date so the card leaves / returns to the
   queue" is therefore unproven end to end.
4. **Further gaps (each a distinct regression):** un-mastering a _reviewed_ card returns it to general review
   (only the never-reviewed case is checked); the general limit test does not prove more than 3 cards were
   eligible; the tag-mode limit is untested; ordering among several due cards in general mode; the `due <= now()`
   boundary is only exercised at ±1–5 days.
5. **Cheapest layer: DB integration in `tests/db/`, through the service layer** (`loadReviewQueue`, `rateCard`,
   `setMastered`), following cookbook §6.2. The unit layer is already adequate (`src/lib/review/scheduler.test.ts`,
   `session.test.ts`) and has no "is due" logic to test; the guidance's "+ unit at time boundaries" should be
   corrected to "integration only, unit already covered" (see Detailed Findings §5).

## Oracle (from sources, not from the implementation)

| #   | Expected behaviour                                                                                                                                        | Source                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| O1  | General review selects from the whole collection, at most the user-set limit of cards                                                                     | PRD FR-010 (`context/foundation/prd.md:110`)                                                            |
| O2  | Tag review selects from that tag's flashcards                                                                                                             | PRD FR-010 (`prd.md:110`)                                                                               |
| O3  | In both modes selection and order follow the spaced-repetition algorithm ("weaker cards appear more often")                                               | PRD FR-010 (`prd.md:110`), rule outputs (`prd.md:141`)                                                  |
| O4  | "Opanowane" removes a card from general review; it stays in tag review; the mark can be undone                                                            | PRD FR-011 (`prd.md:112`), `prd.md:141`                                                                 |
| O5  | A rating ("Nie pamiętam" / "Trudne" / "Łatwe") is mapped onto an existing algorithm's scale and drives scheduling                                         | PRD FR-011 (`prd.md:112`)                                                                               |
| O6  | "Due" means `due <= now()` in UTC; no "due today by local day"; no daily new-card cap; limit 1–100, default 20, kept in localStorage                      | Accepted decisions of S-06, `context/archive/2026-11-13-spaced-review-session/plan.md:32,62-66`         |
| O7  | Tag mode = "all of the tag, weaker first": due by due, then new, then the rest by due; general = due by due, then new by `created_at`, `id`               | Accepted decision, `archive/.../plan.md:140-143`                                                        |
| O8  | Relative FSRS behaviour: "again" schedules sooner than "hard", "hard" sooner than "good" on a review card; a new card rated "again" is due within minutes | ts-fsrs / FSRS method (library behaviour); already asserted in `src/lib/review/scheduler.test.ts:35-78` |

O6 and O7 are team decisions recorded before implementation, not read from the code; they are legitimate oracles.
The PRD does not fix exact intervals, so tests must assert relations (`due > now`, `due` moved later, card absent
/ present) rather than exact FSRS intervals — especially because production fuzzes intervals
(`src/lib/review/scheduler.ts:122`).

## Detailed Findings

### 1. Where the queue rule lives and how time enters it

- `review_queue` is the single source of card selection for the session endpoint and the dashboard count
  (`src/pages/api/review/session.ts:63` → `src/lib/services/review.service.ts:78-89`; `src/pages/dashboard.astro:15`).
- General branch (`20261113200854_review_session.sql:207-209`):

  ```sql
  when p_tag_id is null then
    rs.mastered_at is null
    and (rs.flashcard_id is null or rs.state = 0 or rs.due <= now())
  ```

  Tag branch (`:210-215`): any card linked to the tag via `flashcard_tags`, mastered or not, due or not.

- Order (`:217-226`): bucket 0 = `state > 0 and due <= now()`, bucket 1 = no row or `state = 0`, bucket 2 = the
  rest; then `due` for `state > 0`, then `created_at`, `id`; `limit p_limit`. Limit outside 1–100 → 22023 (`:188-190`).
- "Mastered" means `review_states.mastered_at is not null` (`:202`). It is independent of FSRS state:
  `set_flashcard_mastered` only updates `mastered_at` on an existing row (`:350-351`) and inserts an empty
  (state 0) row for a never-reviewed card (`:342-349`). `record_review` leaves `mastered_at` untouched (`:279-290`).
  So un-mastering a reviewed card returns it to the general queue only when its stored `due` has passed.
- "New" in the app means `state === null || state === 0` (`review.service.ts:68`), matching the SQL bucket 1.
- **Two clocks:** the next `due` is computed in TypeScript with the Worker's `new Date()` (`rate.ts:205`,
  `review.service.ts:113`), but compared in SQL with the DB's `now()`. Skew between Worker and DB is in practice
  sub-second; flagged as speculative (see §6), not a test target.

### 2. How a rating reschedules a card

- `rateCard` reads the stored row, calls `scheduleReview(state | null, rating, now)`, then `record_review` with
  `p_expected_reps` = stored `reps` or `null` (`review.service.ts:104-125`). `scheduleReview` is the fuzzed
  production scheduler (`scheduler.ts:122`); `createScheduler({ enableFuzz: false })` exists for exact tests
  (`scheduler.ts:113-119`) but `rateCard` does not take a scheduler parameter.
- `record_review` inserts on `p_expected_reps is null` with `on conflict do nothing`, otherwise updates
  `where reps = p_expected_reps`; zero rows → 40001; then appends one `review_log` row (`migration:269-302`).
- Failure path the guidance targets: if serialization of the new state broke (`toReviewStateRow`,
  `scheduler.ts:47-59`) or the SQL cast changed (`review_state_from_json`, `migration:93-152`), the card would keep
  its old `due` or fail with 22023, and the queue would keep showing it — invisible to the hermetic service test,
  which stubs the RPC (`src/lib/services/review.service.test.ts:127-172`), and to `check-rls`, which never calls the
  TS scheduler.
- Useful property for a deterministic DB test: because `rateCard` takes `now`, a test can rate a card with a
  `now` in the past (e.g. 60 days ago). The resulting `due` is then far in the past relative to the DB clock, so
  "the card is due again" is provable without waiting or freezing time; rating with the real current time and
  "good" puts `due` in the future, so "the card left general review" is provable too. This is an inference from
  the signatures above, not yet run.

### 3. Existing tests and what each already proves

| Test                                                                                                                     | Layer                     | Proves (Risk #3 facet)                                                                                                  | Does not prove                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/check-rls.mjs:1004-1023` "general queue — overdue first, then new; mastered and not-yet-due absent; limit kept" | DB, plain Node, CI        | general: overdue (due −1 d) before new; mastered (due −2 d) and future (due +5 d) absent; `mastered=false` on every row | that more than 3 cards were eligible (the limit assertion `data.length === 3` passes whenever ≥ 3 are eligible; eligibility depends on cards saved by earlier sections of the script); order among several due cards |
| `check-rls.mjs:1025-1033` "tag queue — mastered included; due by due, then new, then not-yet-due"                        | DB                        | tag: exact order `[mastered(−2d), due(−1d), new, future(+5d)]`, `mastered=true` flag                                    | tag-mode limit                                                                                                                                                                                                       |
| `check-rls.mjs:987-1002` master then un-master a never-reviewed card                                                     | DB                        | row is state 0, `mastered_at` null; it is in the general queue afterwards (`:1019`)                                     | un-mastering a _reviewed_ card                                                                                                                                                                                       |
| `check-rls.mjs:908-967` record_review insert / update / stale reps / invalid state                                       | DB                        | write contract with hand-made JSON                                                                                      | real scheduler output                                                                                                                                                                                                |
| `check-rls.mjs:1035-1042` limit 0 / 101 → 22023                                                                          | DB                        | bounds                                                                                                                  | —                                                                                                                                                                                                                    |
| `src/lib/review/scheduler.test.ts:28-124`                                                                                | unit                      | rating mapping 1/2/3, again → due within minutes, good further than hard, lapse count, row round-trip, fuzz near exact  | anything about the queue                                                                                                                                                                                             |
| `src/lib/review/session.test.ts:38-130`                                                                                  | unit                      | in-session queue ("again" re-appends, hard/good/Opanowane remove), limit parsing 1–100, default 20                      | server-side selection                                                                                                                                                                                                |
| `src/lib/review/requests.test.ts:22-44`                                                                                  | unit                      | session schema limit 1–100 integer, tagId uuid                                                                          | —                                                                                                                                                                                                                    |
| `src/lib/services/review.service.test.ts:79-210`                                                                         | hermetic (stubbed client) | RPC arguments, row mapping (`isNew`), SQLSTATE → error mapping                                                          | any DB behaviour                                                                                                                                                                                                     |

The check-rls states are built from `Date.now()` with day-sized offsets (`check-rls.mjs:821-834`) — i.e. relative
to the wall clock, but with margins large enough that they are not flaky. That is the right pattern for the SQL
`now()` and should be reused, not replaced with fake timers (fake timers cannot reach Postgres).

### 4. Verdict on the §2 response guidance

| Guidance item                                                          | Verdict                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "With a fixed clock and card history"                                  | **Corrected.** The DB rule reads `now()`; a fixed clock is possible only on the TS side (`now` parameter). Use DB-relative history with margins (minutes/days) plus `rateCard(..., now)` with chosen `now` values. Do not use `vi.useFakeTimers` in `tests/db/`: it would not affect the DB and would give false confidence. |
| "A due card appears"                                                   | Partially covered (`check-rls.mjs:1004`) with hand-made state; **gap**: a card that becomes due _because of a real rating_ (rated in the past).                                                                                                                                                                              |
| "A mastered card is absent from general but present in tag review"     | **Covered** (`check-rls.mjs:1017,1025-1033`). Gap: undo for a reviewed card (O4 "mark can be undone").                                                                                                                                                                                                                       |
| "The limit holds"                                                      | Weakly covered for general (eligible count not asserted); **gap** for tag mode. Note: PRD only names a limit for general mode, but the implementation also caps tag mode (`ReviewSession.tsx:111` sends `limit` in both modes; SQL applies `limit` in both) — see Open Questions.                                            |
| "A rating moves the due date"                                          | **Gap at the integration seam.** Unit tests prove the library moves `due`; nothing proves the moved `due` is stored and changes queue membership.                                                                                                                                                                            |
| Must challenge "the scheduler library is correct, so the queue is too" | **Confirmed as the right challenge** — the queue is SQL with its own rule (state/mastered/due buckets) that the library never sees.                                                                                                                                                                                          |
| Anti-pattern "depending on the wall clock"                             | Refine: unavoidable for SQL `now()`; avoid _tight_ wall-clock comparisons (seconds) and sleeps.                                                                                                                                                                                                                              |
| Anti-pattern "happy-path only"                                         | Edge cases to include: card with no state row, state-0 row (mastered/un-mastered never-reviewed), learning card due in minutes, mastered + overdue, more eligible cards than the limit, empty queue for a user with no cards.                                                                                                |
| "Likely cheapest layer: integration (DB) + unit at time boundaries"    | **Corrected to integration only.** There is no TS "is due" logic to unit-test; the unit facets (rating order, again-within-minutes, limit parsing) already exist.                                                                                                                                                            |

### 5. Cheapest useful layer and placement

- New file `tests/db/review-queue.test.ts`, per cookbook §6.2 (`test-plan.md` §6.2): one fresh user per file via
  `signUpUser`, anon-key client so RLS applies, entry through the service layer. `review.service.ts` imports no
  `astro:*` (imports at `review.service.ts:1-14`), as `tests/db/proposal-set.test.ts:5-6` already does with other
  services.
- A fresh user per file matters here: the check-rls limit weakness comes from shared state across script sections;
  in an own-user file the eligible set is exactly what the test created, so `limit` can be asserted with a known
  surplus (e.g. 5 eligible, limit 3).
- Card creation: the suite already has `acceptBody(...)` for cards with a tag (`tests/db/support.ts:111`). History:
  either `rateCard(client, id, rating, now)` (real scheduler, real seam) or hand-made states via `record_review`
  as check-rls does. A helper for hand-made/backdated states belongs in `tests/db/support.ts`, analogous to the
  `insertBackdatedOutcome` exception rule.
- Fuzz: `rateCard` always uses the fuzzed scheduler; assert relations (`due` later than before, card absent/present),
  never exact intervals.
- Whether to keep or move the check-rls S-06 queue steps is a plan decision; they also carry isolation checks
  that belong to Phase 3 (Risk #4).

### 6. Speculative or misleading evidence

- **"Unnoticed for weeks"** (§2 Risk #3 text) — plausible but unevidenced; the dashboard shows the general queue
  size (`dashboard.astro:15`, `src/lib/dashboard.ts:15-21`), which would make an empty queue visible.
- **Worker/DB clock skew** — speculative; effect at most a few seconds on whether a just-due card is shown.
  Not worth a test.
- **"Weaker cards appear more often" (O3)** — delivered only by FSRS intervals plus `due` ordering; no extra
  weighting exists. A test can prove "earlier due first", not "weaker more often"; asserting more would be a vibe
  test.
- **Session limit vs "again" re-queue** — the in-session queue re-appends "again" cards
  (`src/lib/review/session.ts:190-203`), so a session can show more than `limit` _showings_ of at most `limit`
  _distinct_ cards. Consistent with O1 (limit is on cards); already unit-tested (`session.test.ts:60-66`). Not a bug.
- **Archive evidence** (`2026-11-13-spaced-review-session`): its impl-review findings F1 (retried rating stored
  twice), F3 (misleading 409), F7 (no concurrent-rating test) are accepted risks about concurrency, not about
  wrong cards; they do not raise Risk #3's likelihood (`archive/.../reviews/impl-review.md:38-115`).

## Code References

- `supabase/migrations/20261113200854_review_session.sql:167-228` — `review_queue` (selection, order, limit, `now()`)
- `supabase/migrations/20261113200854_review_session.sql:243-304` — `record_review` (compare-and-set on `reps`, log row)
- `supabase/migrations/20261113200854_review_session.sql:317-353` — `set_flashcard_mastered` (only `mastered_at` changes)
- `src/lib/services/review.service.ts:78-143` — `loadReviewQueue`, `rateCard(now)`, `setMastered(now)`
- `src/lib/review/scheduler.ts:106-122` — empty state, `createScheduler`, fuzzed `scheduleReview`
- `src/pages/api/review/rate.ts:205`, `src/pages/api/flashcards/[id]/mastered.ts:366` — the only `new Date()` call sites
- `src/components/review/ReviewSession.tsx:111` — limit sent in both modes
- `scripts/check-rls.mjs:814-1086` — existing S-06 DB checks (CI `ci.yml:55`)
- `tests/db/support.ts`, `tests/db/proposal-set.test.ts` — Phase 1 pattern to extend

## Architecture Insights

- Selection in SQL, scheduling in TS, storage in SQL: the risk sits at the two hand-offs (TS state → JSON → row,
  and row → SQL predicate), not inside either side.
- `now` is injected everywhere in TS; the remaining wall-clock dependency is Postgres `now()`, which is a
  deliberate single-query design (`archive/.../plan.md:79`).

## Historical Context (from prior changes)

- `context/archive/2026-11-13-spaced-review-session/plan.md:140-143` — queue ordering decisions (supported: the
  migration implements them as written, `migration:206-226`).
- `.../plan.md:62-66` — no daily new-card cap, no profile limit, UTC due (supported by code).
- `.../plan.md:207-219,473-481` — planned check-rls integration coverage (supported: implemented at
  `check-rls.mjs:814-1086`).
- `.../reviews/impl-review.md` — F1/F3/F7 concurrency findings accepted; F5 fixed (no "Opanowane" button on a
  mastered card in tag mode).

## Related Research

- `context/archive/2026-11-13-spaced-review-session/research.md`
- `context/changes/testing-sql-data-contract/research.md` (Phase 1; DB test harness)

## Open Questions

1. **Tag-mode limit.** PRD FR-010 names a limit only for general mode; the implementation caps tag sessions at the
   same 1–100 limit. Should Phase 2 pin "tag mode respects the limit" as intended behaviour, or is it a deviation
   to raise? (Recommendation: pin it as current behaviour with a comment, like Phase 1's "pinned current behaviour"
   notes — it was a visible UI choice, not a silent bug.)
2. **check-rls S-06 queue steps** — keep as-is and add only the gaps in `tests/db/`, or move the queue facets into
   `tests/db/review-queue.test.ts` and leave isolation in check-rls for Phase 3? Plan decision.
