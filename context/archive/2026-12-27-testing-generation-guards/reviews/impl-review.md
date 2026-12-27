<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Generation Guards Implementation Plan

- **Plan**: context/changes/testing-generation-guards/plan.md
- **Scope**: Full plan (a9513c0^..aee5696)
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-27
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 4 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | WARNING |

Automated criteria re-run during the review: `npm test` (382 passed), `npm run test:db` (53 passed), lint, UI literals, `astro check`, build, `check:client-only` and `prettier --check` on the phase 5 documents all pass; the three recordings parse and hold no key or `Authorization` header. The break-checks were not repeated; their results come from the implementation run. The CI `smoke` job, which the plan calls the final proof of Phase 4, has not run: the commits are not pushed.

Considered and dropped: a scanned page rejected by the end-reason check stops the whole scan. The plan accepts this under Key Discoveries.

## Findings

### F1 — Cut-off JSON is no longer tested on its own

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/lib/services/ai-generation.service.test.ts:97, src/lib/services/ai-generation.contract.test.ts:71
- **Detail**: Both cut-content tests use `finish_reason: "length"`, so the new end-reason check rejects them before `JSON.parse`. They pass for a different reason than their names say, and nothing tests the message of the "content is not JSON" error, which the route logs. The plan itself specified `length` for the contract row.
- **Fix**: Use `finish_reason: "stop"` in the older test, and add a contract row with cut content and `stop` that also asserts the message does not hold the content.
- **Decision**: FIXED

### F2 — The provider's error message is missing from the log

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/ai-generation.service.ts:119
- **Detail**: A response with `choices[0].error` is rejected, but `describeUpstream` reads only the top-level `error`. With `finish_reason: "stop"` the log says "Model did not finish its answer (finish_reason: stop)", and the real cause is lost. The user still sees the correct 502.
- **Fix**: Report `choices[0].error.message` in `describeUpstream` too, cut to 200 characters like the top-level one, and assert it in the choice-error test.
- **Decision**: FIXED (test first)

### F3 — No test covers the step from the service result to the response meta

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/ai/proposals.ts:106
- **Detail**: The route builds `meta` as an untyped literal, and the client treats a missing `knownLookup` as "ok". If a later edit drops or renames the field, types and tests stay green and the warning silently disappears.
- **Fix**: Add a shared `GenerationMeta` type in `src/types.ts`, with the new fields required on the server and `Partial` on the client.
  - Strength: The type check then catches a dropped or renamed field, with no new test layer.
  - Tradeoff: One more shared type; the client keeps its own runtime guard.
  - Confidence: HIGH — shared response types already live in `src/types.ts`.
  - Blind spot: None significant.
- **Decision**: FIXED (shared `GenerationMeta` type)

### F4 — The empty-result notice is not announced to screen readers

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/lesson/LessonGenerator.tsx:518
- **Detail**: The notices above a draft have `role="status"`; the box shown when no proposals remain has none. The old notice had the same gap.
- **Fix**: Put `role="status"` on the box.
- **Decision**: FIXED

### F5 — Three outdated or too strong statements about tests

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/foundation/test-plan.md:83, :91, :141, :212; vitest.db.config.ts:16; tests/db/support.ts:2
- **Detail**: (1) §4 says 24 unit test files; there are 27. (2) The Phase 4 note says rejected words never return "in any case or spacing", but the tests check one variant each and the same note lists a word that does return. (3) Three places say one signed-up user per file, while the plan asked for one per scenario; the DB suite now signs up 15 users against a local limit of 30 in five minutes.
- **Fix**: Correct the count, narrow the claim to "also in a different case or spacing, apart from the exception below", and say "one user per file, or per scenario when it needs its own history" with the limit named.
- **Decision**: FIXED

### F6 — The failed-lookup warning disappears after a reload

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/lesson/LessonGenerator.tsx:192
- **Detail**: The draft is restored from localStorage, but its notices are not, so after a reload the user no longer sees that the list may hold words rejected earlier. The code comment and the plan intend this; it matters slightly more now that FR-015 names the notice.
- **Fix**: Accept it and leave the code as it is.
  - Strength: Keeps the stored draft format unchanged, which the plan lists under "What We're NOT Doing".
  - Tradeoff: After a reload the user may review without the warning; rejecting the word again costs one click.
  - Confidence: HIGH — the plan says the notices clear like today's notice.
  - Blind spot: How often the lookup fails in production is unknown; the log field `knownLookup` shows it.
- **Decision**: SKIPPED — not among the requested fixes; the plan intends this behaviour
