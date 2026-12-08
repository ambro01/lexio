# Review fixes — generate-ui-contract

Queued from `reviews/impl-review.md`.

## F1 — `ProposalReviewItem` ids from `useId`

- **Where**: `src/components/lesson/ProposalReviewItem.tsx:57` (`idPrefix = \`proposal-${String(index)}\``)
- **Why**: two review lists on one page (e.g. `/dev/generate-states` when form (b) or (c) holds a draft next to section (d)) produce duplicate `proposal-N-*` ids, so `htmlFor`/`aria-describedby` resolve to the wrong card. Real `/generate` and `/add` render one list, so users are unaffected today.
- **Fix**: build `idPrefix` from `useId()` (keep `index` for handlers only); regression-check `/add`, `/generate`, `/dev/add-states`, `/dev/generate-states`. Out of scope for this change (plan D4 froze the shared card); belongs in its own change.
