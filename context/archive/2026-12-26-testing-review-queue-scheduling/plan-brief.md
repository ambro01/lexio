# Review Queue and Scheduling Test Suite — Plan Brief

> Full plan: `context/changes/testing-review-queue-scheduling/plan.md`
> Research: `context/changes/testing-review-queue-scheduling/research.md`

## What & Why

Rollout Phase 2 of the test plan, Risk #3: review shows the wrong cards — due cards don't come back, "Opanowane"
cards leak into general review or vanish from tag review, the limit is ignored, or a rating doesn't reschedule. The
queue rule is SQL; the scheduler is TypeScript. "The library is correct, so the queue is too" is exactly what no test
proves today.

## Starting Point

`review_queue` selects cards against the database clock (`now()`). `scripts/check-rls.mjs` already checks the queue
order and mastered rules with hand-made states in CI. The Phase 1 Vitest DB harness (`tests/db/`) exists. Nothing
runs a real rating through `rateCard` → `record_review` → `review_queue`.

## Desired End State

`npm run test:db` (CI `smoke` job) also proves: the ±1 minute due boundary, due order, the limit with surplus cards
(general and tag), undoing "Opanowane" on a reviewed card, an unknown tag → empty list, and that a real rating moves
a card out of / back into general review. `review_queue`'s raw shape is pinned. Cookbook §6.3 explains how to test
time-dependent rules.

## Key Decisions Made

| Decision                        | Choice                                                                                                       | Why (1 sentence)                                                                      | Source   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | -------- |
| How to control time             | History placed relative to the DB clock (≥ 1 min margins); `rateCard(now)` with a past `now`; no fake timers | `review_queue` reads Postgres `now()`, which fake timers cannot reach                 | Research |
| Test layer                      | DB integration only, through the service layer                                                               | No TS "is due" logic; unit facets already exist                                       | Research |
| Existing `check-rls` S-06 steps | Keep as they are; add only the gaps                                                                          | A working CI gate stays put; Phase 3 owns that script                                 | Plan     |
| Tag-mode limit                  | Pin as current behaviour, with a comment                                                                     | PRD names a limit only for general mode, but a regression either way should be caught | Plan     |
| `review_queue` raw shape        | Add to `rpc-contract.test.ts`                                                                                | The service relies on null `due`/`state`; cookbook §6.2 asks for it                   | Plan     |
| Interval assertions             | Relational only (later/earlier, present/absent)                                                              | Production fuzzes intervals; exact intervals are library behaviour                    | Research |

## Scope

**In scope:** review helpers in `tests/db/support.ts`; `review_queue` raw-shape test; `tests/db/review-queue.test.ts`
(8 rule tests); test-plan §6.3, §6.5, §3 updates.

**Out of scope:** changes to `src/` or migrations; moving `check-rls` steps; concurrency; cross-user access
(Phase 3); endpoints/UI; new unit tests; Stryker.

## Architecture / Approach

Each test file signs up a fresh user and creates tagged cards with `acceptBody`. History comes from two sources:
`writeHandMadeState` (a single test-only helper that goes through `record_review`) for boundaries and ordering, and
`rateCard` with chosen `now` values for the real scheduler seam. Assertions read `loadReviewQueue` ids and flags,
and compare against literals from FR-010/FR-011 and the S-06 decisions.

## Phases at a Glance

| Phase                         | What it delivers                          | Key risk                                       |
| ----------------------------- | ----------------------------------------- | ---------------------------------------------- |
| 1. Review helpers + raw shape | Helpers; `review_queue` key/type contract | Helper hides the direct-write exception badly  |
| 2. Queue and rating suite     | 8 rule tests incl. the real-rating seam   | Order ties among new cards (same `created_at`) |
| 3. Cookbook + plan sync       | §6.3 pattern, §6.5 note, §3 `complete`    | Pattern written too abstractly to follow       |

**Prerequisites:** local Supabase (CLI 2.117.0) running; Phase 1 harness on master.
**Estimated effort:** ~1 session across 3 phases.

## Open Risks & Assumptions

- Assumes the Node process and the local DB share one clock; margins of ≥ 1 minute absorb skew.
- Cards from one `acceptBody` call share `created_at`; order among new cards is asserted only for cards created in
  separate calls.

## Success Criteria (Summary)

- Loosening the due predicate or dropping the mastered filter in `review_queue` makes the suite fail (mutation checks).
- A broken rating seam (state not stored or not moved) fails the real-rating tests.
- The suite is green twice in a row on the same stack.
