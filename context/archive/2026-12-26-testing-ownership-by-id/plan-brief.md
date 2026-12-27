# Ownership by Id Test Suite — Plan Brief

> Full plan: `context/changes/testing-ownership-by-id/plan.md`
> Research: `context/changes/testing-ownership-by-id/research.md`

## What & Why

This is rollout Phase 3 of the test plan (Risk #4). It proves that a signed-in user B cannot read, edit, delete, tag,
rate or mark "Opanowane" user A's card by passing its id. B must also be unable to tell A's card from one that does
not exist. The PRD requires that a user never sees another user's flashcards or tags.

## Starting Point

Ownership is enforced entirely in Postgres. All functions are `security invoker`, the writing RPCs run an RLS-filtered
visibility check, and composite ownership foreign keys tie each row to its card's owner. `scripts/check-rls.mjs`
already covers most cross-user denials with raw calls in CI. Five gaps remain:

- "Opanowane" on a card with no state row, and un-mastering;
- B changing A's tags by id;
- no guard against `security definer`;
- no pass through the service layer the routes call;
- no check that A's id looks the same to B as an id nobody owns.

## Desired End State

`npm run test:db` gains two files, green in CI.

- `migration-guard.test.ts` fails on any `security definer` in the migrations.
- `ownership.test.ts` runs 9 id-based service operations as user B. Each shows four things:
  - A's own call succeeds (control);
  - B on A's id gives the same result as B on a random uuid;
  - A's data is unchanged;
  - B's data is unchanged.

Cookbook §6.4 explains how to add a row for the next id-based endpoint.

## Key Decisions Made

| Decision                     | Choice                                                              | Why (1 sentence)                                                                                                           | Source   |
| ---------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------- |
| Where the boundary is tested | DB integration, not HTTP routes                                     | Routes hold no ownership logic; a real DB is the cheapest layer that does not lie                                          | Research |
| Oracle                       | B's result on A's id = B's result on a random uuid, and A unchanged | Derived from the PRD's "never sees" without hard-coding SQL error codes; catches existence leaks that "A unchanged" misses | Research |
| Test location                | New `tests/db/ownership.test.ts`; `check-rls` left as is            | Follows the Phase 2 precedent and gives §6.4 a structured reference test                                                   | Plan     |
| `security definer` guard     | Static scan of migration files, comments stripped                   | No DB access or new dependency; fails at the line that introduces it                                                       | Plan     |
| Entry point                  | Service layer (`updateFlashcard`, `setMastered`, `rateCard`, …)     | Proves the user-visible outcome (not found → 404) at the same cost                                                         | Plan     |
| Tag-link removal             | A 204 no-op is the expected result                                  | It is the route's documented contract, and it is indistinguishable from "already gone"                                     | Research |
| Vacuous-pass protection      | A's positive control for every row                                  | A wrong fixture id would otherwise make every denial pass                                                                  | Plan     |

## Scope

**In scope:** the 9 service operations (read, edit, delete, tag add, tag remove, rate with and without a state row,
master without a state row, un-master); review queue by A's tag; raw `tags` update and delete by id; the migration
guard; cookbook §6.4 and §6.5; §3 status.

**Out of scope:** Astro handlers; a `pg_proc` catalog query; changes to `check-rls.mjs`; signed-out-only tests; list
and word-keyed endpoints; any fix to app code or migrations.

## Architecture / Approach

The suite has two users per file. A's fixture is built in `beforeAll`, one card per destructive operation. Each
`it.each` row snapshots both users and runs B on A's id and B on a random id. It then compares the normalised outcomes
(`ok` plus value, or the error class), snapshots again, and only then runs A's control. The guard reads the migration
files, strips comments and checks that it found real function declarations, so it cannot pass vacuously.

## Phases at a Glance

| Phase                       | What it delivers                                                  | Key risk                                                               |
| --------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1. Migration guard          | Static test: no `security definer` in migrations                  | False positives from comments (handled by stripping them)              |
| 2. Two-user ownership suite | 9 parity rows plus queue and tag checks through the service layer | Control order changing A's snapshot (snapshots run before the control) |
| 3. Cookbook and plan sync   | §6.4 recipe, §6.5 note, §3 `complete`                             | None material                                                          |

**Prerequisites:** a local Supabase stack (`npx supabase start`), with env from `npx supabase status -o env`.
**Estimated effort:** about 1–2 sessions across 3 phases.

## Open Risks & Assumptions

- A red assertion means a real leak: stop and report, never adjust the expectation.
- The static guard misses functions created outside migrations. AGENTS.md makes migrations the only path to production.

## Success Criteria (Summary)

- Every id-based operation on another user's card looks to B exactly like an operation on a non-existent card, and
  both users' data are unchanged.
- Introducing `security definer` or dropping a visibility check turns the suite red.
- The next id-based endpoint has a documented recipe for its test.
