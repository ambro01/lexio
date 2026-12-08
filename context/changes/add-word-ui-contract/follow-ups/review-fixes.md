# Review fixes — add-word-ui-contract

Queued from `reviews/impl-review.md` (2026-12-08).

## F3 — Neutral fallback error when retry is not offered

- **Where**: `src/components/collection/shared.tsx:9, 42` (`NETWORK_ERROR`, `serverError` in `requestJson`), used by every island (collection, review, add).
- **Problem**: The generic messages end with "Spróbuj ponownie.", which is also shown when `canRetry(status)` is false and no retry button appears. This happens for non-JSON edge 503/520/524 responses and for 429.
- **Do**: Drop "Spróbuj ponownie." from the fallback when `!canRetry(status)`, or let callers pick the suffix. This is a copy change, so it belongs to its own change, not to `add-word-ui-contract`, which had no copy changes.

## F5 — Put /generate (and /review) on the UI contract

- **Where**: `src/pages/generate.astro` and the `/generate` islands (`LessonGenerator`, `PdfLessonInput`, `TooEasyGroup`). `/review` still uses `actionClass`.
- **Problem**: The shared `ProposalReviewItem` card is now on tokens, but it sits inside `/generate`'s legacy glass shell (`bg-white/10 text-white`, purple links), so the page is half-migrated.
- **Do**: Open the next UI-contract change (`/10x-ui src/pages/generate.astro`), then do `/review`.
