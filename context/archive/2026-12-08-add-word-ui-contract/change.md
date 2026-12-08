---
change_id: add-word-ui-contract
title: Add word UI contract
status: archived
created: 2026-12-08
updated: 2026-12-08
archived_at: 2026-12-08T20:25:36Z
---

## Notes

UI change opened from `/10x-ui src/pages/add.astro`.

- **View (one):** `/add` — `src/pages/add.astro`, `src/components/manual/AddWord.tsx` (plus the card it renders, `src/components/lesson/ProposalReviewItem.tsx`, shared with `/generate` — scope to be decided in research).
- **Token source:** `src/styles/global.css` (`:root` / `.dark`, published by `@theme inline`); components in `src/components/ui` and on-token helpers in `src/components/collection/shared.tsx`.
- **Contract variant:** existing design system — extend it (contract from `dashboard-ui-contract` and `collection-ui-contract`, rules in `AGENTS.md` "UI contract"); no new palette, no `shadcn init`.
- **Hardcoded-value scan baseline (2026-12-08):** `add.astro` 6 hits / 3 lines, `AddWord.tsx` 25 / 14, `ProposalReviewItem.tsx` 33 / 17.
