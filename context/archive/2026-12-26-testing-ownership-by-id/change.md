---
change_id: testing-ownership-by-id
title: Prove no id-based operation crosses users (test rollout Phase 3)
status: archived
created: 2026-12-26
updated: 2026-12-27
archived_at: 2026-12-27T10:14:17Z
---

## Notes

Open a change folder for rollout Phase 3 of context/foundation/test-plan.md: "Ownership by id".
Risks covered: #4 (abuse) A signed-in user reads, edits, deletes, rates or marks "Opanowane" another user's card by passing its id to an endpoint or database function.
Test types planned: integration (two users).
Risk response intent: #4 — prove that user B gets a denial or empty result (never A's data) for every id-based operation on A's card, and that A's data is unchanged afterwards; challenge "RLS on tables covers everything"; avoid testing only the signed-out user.
After creating the folder, follow the downstream continuation rule.
