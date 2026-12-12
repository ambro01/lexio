# Review fixes — review-ui-contract

Queued from `reviews/impl-review.md` triage (2026-12-12).

## F4 — Sign-in link for 401 in the shared ErrorBox

- **Source**: impl-review F4 (accepted in this change; the fix goes in a new change, not here).
- **Problem**: Because of the `canRetry` gate, a 401 (expired session) during an island request shows only the message, with no action. This affects every view that uses `ErrorBox` (`src/components/collection/shared.tsx`), not just `/review`.
- **Proposed change**: When the failure status is 401, `ErrorBox` (or its callers) shows a sign-in link (`buttonVariants`, on tokens) that returns the user to the current page. Open it as a separate change with `/10x-new`.
