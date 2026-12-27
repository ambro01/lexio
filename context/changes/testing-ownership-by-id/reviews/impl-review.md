<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Ownership by Id Test Suite

- **Plan**: context/changes/testing-ownership-by-id/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-27
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 1 observation

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Checked on 2026-12-27: `npm run test:db` 7 files / 53 tests pass on a local stack with leftover data; lint and `astro check` clean. All 9 parity rows, the queue check and the raw tag check match the plan. The commits of this change touch no file in `src/` or `supabase/`. `npm run check:rls` fails 2 steps locally (stale expected reps, concurrent ratings: the `40001` call times out on the local PostgREST v14.18); all cross-user steps pass, and CI run 52020670333, which includes `check:rls`, is green. The manual red checks were not repeated; they rest on the ticked Progress rows.

## Findings

### F1 — A `/*` inside a line comment can hide a real `security definer`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tests/db/migration-guard.test.ts (`stripComments`)
- **Detail**: Block comments are stripped before line comments. A line comment such as `-- see src/*` opens a false block comment, and everything up to a later `*/` is removed, code included. Reproduced: a `security definer` function between `-- see src/*` and `-- see lib/*/x` is not detected. No migration contains `/*` or `*/` today, so nothing is hidden now.
- **Fix**: Strip both kinds in one left-to-right pass: `sql.replace(/\/\*[\s\S]*?\*\/|--.*$/gm, "")`.
- **Decision**: FIXED

### F2 — The guard does not cover views

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tests/db/migration-guard.test.ts
- **Detail**: A Postgres view runs with its owner's rights unless it is created with `security_invoker = true`, so a view over `flashcards` could expose every user's rows without the words `security definer`. No migration creates a view today, and the plan limits the guard to functions.
- **Fix**: Add a guard test that fails on a `create view` without `security_invoker` when the first view is planned, or now as prevention.
- **Decision**: SKIPPED
