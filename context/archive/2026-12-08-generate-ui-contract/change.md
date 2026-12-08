---
change_id: generate-ui-contract
title: Generate UI contract
status: archived
created: 2026-12-08
updated: 2026-12-08
archived_at: 2026-12-08T21:14:18Z
---

## Notes

UI change opened from `/10x-ui src/pages/generate.astro`.

- **View (one):** `/generate` — `src/pages/generate.astro`, `src/components/lesson/LessonGenerator.tsx`, `src/components/lesson/PdfLessonInput.tsx`, `src/components/lesson/TooEasyGroup.tsx`. `ProposalReviewItem.tsx` (shared with `/add`) is already under the contract — out of scope except for regressions.
- **Token source:** `src/styles/global.css` (`:root` / `.dark`, published by `@theme inline`); components in `src/components/ui` and on-token helpers (`inputClass`, `ErrorBox`, `Spinner`, `requestJson`) in `src/components/collection/shared.tsx`.
- **Contract variant:** existing design system — extend it (contract from `dashboard-ui-contract`, `collection-ui-contract`, `add-word-ui-contract`; rules in `AGENTS.md` "UI contract"); no new palette, no `shadcn init`.
- **Hardcoded-value scan baseline (2026-12-08):** `generate.astro` 7 hits / 4 lines, `LessonGenerator.tsx` 45 / 25, `PdfLessonInput.tsx` 19 / 12, `TooEasyGroup.tsx` 10 / 5 — 81 / 46 total. `ProposalReviewItem.tsx` 0.
- **Candidate charges (to confirm in research):** off-contract glass card + gradient h1 + palette links in `generate.astro:33-45`; local `inputClass`/`primaryClass`/`outlineClass` (`LessonGenerator.tsx:54-56`); local `postJson` (`:58`) and `ErrorBox` (`:116`) duplicating `shared.tsx`; spinner copied 5×; inputs with `focus:outline-none` and no `focus-visible` ring; hand-rolled tablist (`:432-452`) — check arrow-key navigation.
- **Gate / guard:** kitchen sink `/dev/generate-states`; extend `FILES` in `scripts/check-ui-literals.mjs`; update `AGENTS.md` "UI contract".
