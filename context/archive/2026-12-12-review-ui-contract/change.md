---
change_id: review-ui-contract
title: Review UI contract
status: archived
created: 2026-12-12
updated: 2026-12-12
archived_at: 2026-12-12T21:18:46Z
---

## Notes

UI change opened from `/10x-ui src/pages/review.astro`.

- **View (one):** `/review`: `src/pages/review.astro`, `src/components/review/ReviewSession.tsx`.
- **Token source:** `src/styles/global.css` (`:root` / `.dark`, published by `@theme inline`); components in `src/components/ui` (`Button`, `Badge`, `Input`) and on-token helpers (`inputClass`, `optionClass`, `ErrorBox`, `Spinner`, `requestJson`) in `src/components/collection/shared.tsx`.
- **Contract variant:** existing design system. Extend it (rules in `AGENTS.md` "UI contract", same pattern as `profile-ui-contract`); no new palette, no `shadcn init`.
- **Hardcoded-value scan baseline (2026-12-12):** `review.astro` 3 lines, `ReviewSession.tsx` 36 lines; 0 role-token classes; `ui/` import: `Button` only (`Badge` exists, unused; `primaryClass` overrides `Button` variants).
- **Pre-audit charges (for research `## Charges`):**
  1. Missing tokens: page frame: glass card `bg-white/10`, gradient heading `from-blue-200 to-purple-200`, back link `text-purple-300` (`review.astro:29-34`); `/profile` already uses `bg-card` + `buttonVariants`.
  2. Missing tokens: `primaryClass` `bg-purple-600` (`ReviewSession.tsx:41`), selected mode `border-purple-400 bg-purple-600/40` (`:200`), state colours as palette (`text-red-300` `:264`, `green-300`/`emerald-200` `:304,411`, `amber-*` `:281,307,348`), helper text 15× `text-blue-100/xx`.
  3. Missing shared component: hand-rolled pills instead of `ui/badge.tsx` (`ReviewSession.tsx:358,363`), card surface as raw `div bg-white/5` (`:354`), legacy empty `actionClass` everywhere (`shared.tsx:18`).
  4. Accidental architecture: a failed `listTags` read becomes `[]` (`review.astro:13-23`), so the view says "Nie masz jeszcze tagów. Dodaj je w Kolekcji." (`ReviewSession.tsx:239-240`) to a user who has tags.
  5. Accidental architecture: `AGENTS.md:55` declares `actionClass` "legacy for `/review` only"; no guard entry in `scripts/check-ui-literals.mjs`; no `/dev/review-states` kitchen sink.
