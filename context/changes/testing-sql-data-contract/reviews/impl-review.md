<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: SQL Data Contract Test Suite

- **Plan**: context/changes/testing-sql-data-contract/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-26
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 3 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |

Success criteria re-run on 2026-12-26: `npm run test:db` 3 files / 22 tests pass; without env it fails with the helper's message; `npm test` 24 files / 346 tests, no `tests/db` file; lint and `astro check` clean; no production metric helper imported in `tests/db/`; `test:db` found in ci.yml, AGENTS.md, test-plan.md; CI run 52006331061 green (smoke ran the DB suite). All manual rows ticked by the user. No production code changed (`git diff 897077a..HEAD -- src supabase scripts` empty).

## Findings

### F1 — DB suite has no guard against a non-local Supabase URL

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tests/db/support.ts:12-23
- **Detail**: `requireEnv()` accepts any `SUPABASE_URL`. A shell with production values set would make `npm run test:db` sign up real users and, via `insertBackdatedOutcome`, write `proposal_outcomes` rows directly, bypassing `accept_proposal_set`. `scripts/check-rls.mjs` has the same gap, so this follows existing practice, but this suite is the only one with a direct outcome write.
- **Fix**: In `requireEnv()`, throw unless `new URL(url).hostname` is `127.0.0.1`, `localhost` or `[::1]`.
- **Decision**: PENDING

### F2 — Cookbook says "one user per file", but a reference test uses one per `describe`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: context/foundation/test-plan.md:127, vitest.db.config.ts:11
- **Detail**: §6.2 and the config comment say one fresh user per file in a top-level `beforeAll`. `tests/db/proposal-set.test.ts` (lines 191, 252, 291) signs up one user per `describe`, as its Phase 2 contract asks. A future author following the cookbook might "fix" the reference test, or think it breaks the rule.
- **Fix**: Reword both to "one fresh user per file, or per `describe` when cases need isolated data; keep the total per run small (sign-up rate limit)".
- **Decision**: PENDING

### F3 — Raw-shape check on `n` passes for null or empty string

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tests/db/rpc-contract.test.ts:132
- **Detail**: `Number.isInteger(Number(row.n))` is true for `null` and `""` (both become 0). The contract says `n bigint` non-null; `getQualityStats` coerces with `Number(row.n)`, so a null `n` would count silently as 0 and this check would not catch it.
- **Fix**: Before the integer check, assert `typeof row.n` is `"number"` or `"string"` (bigint may arrive as a string).
- **Decision**: PENDING

### F4 — Whitespace folding and the corrected word are not exercised

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: tests/db/proposal-set.test.ts:190-285
- **Detail**: The research names the `word_key` rule `lower(btrim(regexp_replace(word, '\s+', ' ', 'g')))` as part of risk #1. The duplicate case covers case folding only (`Give up` / `give up`), not whitespace. The `accepted_corrected` item ("take off") edits only the translation, so its final word equals the AI original. A regression that stored the original word instead of the final word would go unnoticed.
- **Fix**: Make the duplicate case's second item `"  give   up "` (whitespace + case), and edit the word as well as the translation in the corrected item (e.g. final word "take off (plane)"), keeping literal expectations.
  - Strength: Two one-line fixture edits close two named regressions in risk #1 without new tests or users.
  - Tradeoff: Changes Phase 2 fixtures the user has already verified by hand; the expected literals for those rows change.
  - Confidence: MED — the whitespace expectation follows the migration's `word_key` and PRD "one card per word"; the edited word must still fold to a different key so it is not treated as a duplicate.
  - Blind spot: Haven't checked whether `acceptRequestSchema` trims words before the RPC, which would make the whitespace case pass on the TS side alone.
- **Decision**: PENDING

### F5 — Test plan §3 still shows Phase 1 as "change opened"

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: context/foundation/test-plan.md:72
- **Detail**: All three phases and the epilogue are committed and §5 marks the DB gate as required, but the §3 Phased Rollout status column for Phase 1 still reads `change opened`.
- **Fix**: Update the status via the `/10x-test-plan` orchestrator when it next runs (it owns that column), or set it by hand to its implemented value.
- **Decision**: PENDING
