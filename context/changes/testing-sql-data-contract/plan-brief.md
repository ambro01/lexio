# SQL Data Contract Test Suite — Plan Brief

> Full plan: `context/changes/testing-sql-data-contract/plan.md`
> Research: `context/changes/testing-sql-data-contract/research.md`

## What & Why

Test plan §3 Phase 1 covers risks #1 (accepting a set leaves the collection or outcome records wrong), #2 (a migration
changes what an SQL function returns: green locally, broken on production after `db push`) and #6 (the quality rate
shows a misleading number). It adds the project's first DB integration + contract suite: Vitest against a local
Supabase built from zero by the migrations, required in CI.

## Starting Point

DB behaviour is checked today only by the `check:rls` script (simple set, merge, rollback, stats totals). Vitest unit tests
use stub clients and run with no DB. Nothing asserts a mixed set, a duplicate word in one set, the rate against the PRD,
or `recent = false` rows. The generated types hide that `model` can be null and that `n` may arrive as a string.

## Desired End State

`npm run test:db` runs a suite in `tests/db/` that proves the PRD rules for set acceptance and the quality rate, and the
raw shapes of `accept_proposal_set` and `proposal_outcome_stats`. The CI `smoke` job runs it on a from-zero stack, so
drift fails CI. `test-plan.md` §6.2 explains how to add the next DB test and gives a short post-`db push` checklist.

## Key Decisions Made

| Decision                     | Choice                                                                                                                     | Why (1 sentence)                                                                             | Source          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------- |
| Suite home                   | Vitest, `vitest.db.config.ts` + `test:db`, files in `tests/db/`                                                            | Test plan §4 names Vitest, and the `ci` job's `npm test` (no DB) must not pick it up         | Research / Plan |
| Entry layer                  | Request body → `acceptRequestSchema` → `toAcceptSetItems` → `acceptProposalSet` → `getQualityStats`, on a real anon client | Covers both sides of the TS↔SQL boundary without a server or build                           | Plan            |
| Duplicate word in one set    | Pin current behaviour: 1 card (first content), 2 outcome rows, 2nd `merged=true`, both count in the rate                   | Matches FR-005 (one card per word) with no production change                                 | Plan            |
| Accepted `inCollection` item | Pin as a rule: merge keeps old content, adds the tag, `accepted_unchanged`, counts in the rate                             | Turns an undocumented decision into a contract                                               | Plan            |
| `recent = false` rows        | Test-only direct insert with `created_at = now() - 31 days`                                                                | Pins the 30-day split without a clock or SQL change; an explicit exception to the write rule | Plan            |
| Loud drift                   | Raw-shape assertion on `proposal_outcome_stats` (enums, keys, `n` numeric, Σn = own row count)                             | The service skips unknown values silently, so the test must not                              | Plan            |
| Oracle                       | Literal expected values derived by hand from the PRD and contract-surfaces, never production helpers                       | Avoids the §2 "recomputing the metric with production code" anti-pattern                     | Research        |
| Post-`db push`               | 3–5 step manual checklist in §6.2                                                                                          | Closes interview Q2 at minimal cost                                                          | Plan            |

## Scope

**In scope:**

- DB Vitest config, `test:db` script, `tests/db/support.ts` (env guard, client, fresh user, builders, backdating helper)
- `rpc-contract`, `proposal-set` and `quality-rate` test files
- One step in the CI `smoke` job; test-plan §5/§6.2/§6.5; the AGENTS.md commands entry

**Out of scope:**

- Any production code or migration change (duplicate validation, classification, logging)
- HTTP route / e2e tests; changes to `check-rls.mjs`; branch-protection settings
- Review, ownership, known-word and model-output tests (§3 Phases 2–4)
- Fixing the observation that a user can backdate their own outcome rows (noted only)

## Architecture / Approach

Each test file signs up its own user on the local stack and drives the real chain: it describes a set in PRD terms
(decision, original, inCollection, final), parses it with the production schema, transforms it, accepts it through the
service, then reads its own rows and `getQualityStats`. Expectations are literals, for example a mixed set gives
`{created: 2, merged: 1, rejected: 3}` and a lesson rate of `4/5`. A fixed set with 2 backdated wrong rows gives
`recent 4/6`, `all 4/8`, and manual `1/1` counted apart. A separate test asserts the raw RPC shapes.

## Phases at a Glance

| Phase                                     | What it delivers                                                            | Key risk                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1. Harness + RPC contract (#2)            | `test:db` runnable; raw shapes of both RPCs asserted                        | Suite silently skips without env (guarded: it throws)           |
| 2. Set acceptance + quality rate (#1, #6) | Mixed set, duplicate, rollback; rate vs PRD incl. all/recent, manual, empty | Duplicate behaviour is inferred; if it differs, stop and report |
| 3. CI gate + cookbook                     | Step in the `smoke` job; §5/§6.2/§6.5; AGENTS.md                            | Local auth sign-up rate limit in CI alongside `check:rls`       |

**Prerequisites:** Docker + Supabase CLI 2.117.0 locally (`npx supabase start`); no `astro dev` running during builds.
**Estimated effort:** ~2 sessions across 3 phases.

## Open Risks & Assumptions

- The duplicate-word expectation is inferred from `save_flashcard`. The first run confirms it or stops the phase.
- Backdating relies on the insert-own policy accepting an explicit `created_at`. If it does not, the all/recent split
  needs a new decision.
- "Required" means the `smoke` job fails. Making that job a required status check is a GitHub setting for the owner.

## Success Criteria (Summary)

- A from-zero DB passes `npm run test:db`; a renamed outcome or a changed rate makes it fail with a readable message.
- CI's `smoke` job runs the suite on every push and PR to `master`.
- §6.2 lets someone add the next DB test without reading this plan.
