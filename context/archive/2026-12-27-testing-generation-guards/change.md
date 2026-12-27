---
change_id: testing-generation-guards
title: Prove known-word suppression and clean failure on invalid model output
status: archived
created: 2026-12-27
updated: 2026-12-27
archived_at: 2026-12-27T10:00:54Z
---

## Notes

Open a change folder for rollout Phase 4 of context/foundation/test-plan.md: "Generation guards".
Risks covered: #5 (a word rejected as "Znam / nieprzydatne" or "Za łatwe" is proposed again in a later lesson, or a word rejected as "Błędne" is suppressed for good), #7 (the model returns an invalid or partial response and generation presents junk or partial proposals as success instead of a clean error).
Test types planned: unit + contract (recorded model responses); for #5 also one integration check on the source data, per §2 guidance.
Risk response intent:

- #5: prove that known and too-easy rejections never return, "Błędne" rejections may return, and manual add is still allowed. Challenge "a filter in code means the data is right". Avoid building the expected list with the filter under test.
- #7: prove that an invalid, truncated or wrongly shaped model response ends in a clear error and no proposals or records appear. Challenge "we validate the response, so we are safe". Avoid mocking validation internals instead of feeding a real response.
  After creating the folder, follow the downstream continuation rule: suggest the next natural command (/10x-research, then /10x-plan, then /10x-implement or /10x-tdd) unless there is a blocker.
