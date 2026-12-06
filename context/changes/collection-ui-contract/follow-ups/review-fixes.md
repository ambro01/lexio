# Review follow-ups: collection-ui-contract

Source: `reviews/impl-review.md` (2026-12-06).

## F5 — Move the remaining islands onto the UI contract (deferred D1)

These islands still define their own `inputClass` / `actionClass` / `outlineClass` with palette literals, which breaks the AGENTS.md "Fields" rule (import the tokenised helpers from `src/components/collection/shared.tsx` instead of copying):

- `ReviewSession.tsx` (/review) — uses the shared helpers but keeps its own palette classes; drop its `actionClass` uses, then delete `actionClass` from `shared.tsx`
- `AddWord.tsx` (/add) — lines 41, 44
- `LessonGenerator.tsx`, `PdfLessonInput.tsx`, `ProposalReviewItem.tsx`, `TooEasyGroup.tsx` (/generate) — lines 53/56, 78, 30-33, 23
- `ProfileForm.tsx` (profile) — line 18

Order: /review → /add → /generate → profile. One `/10x-ui <view>` change per view, each with its own kitchen sink and an extended `check:ui-literals` file list.
