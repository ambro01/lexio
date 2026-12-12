---
change_id: stats-ui-contract
title: Stats UI contract
status: archived
created: 2026-12-12
updated: 2026-12-12
archived_at: 2026-12-12T21:49:03Z
---

## Notes

UI change opened from `/10x-ui src/pages/stats.astro`.

- **View (one):** `/stats`: `src/pages/stats.astro`.
- **Token source:** `src/styles/global.css` (`:root` / `.dark`, published by `@theme inline`); components in `src/components/ui`, `buttonVariants`, `src/components/LoadError.astro`.
- **Contract variant:** existing design system. Extend it (rules in `AGENTS.md` "UI contract", same pattern as `profile-ui-contract` / `review-ui-contract`); no new palette, no `shadcn init`.
- **Hardcoded-value scan baseline (2026-12-12):** `stats.astro` 22 lines; 0 role-token classes; 0 imports from `ui/` or shared components.
- **Pre-audit charges (for research `## Charges`):**
  1. Missing tokens: page frame: glass card `bg-white/10` (`stats.astro:73`), gradient heading `from-blue-200 to-purple-200` (`:75`), links `text-purple-300` (`:78,88,95`); `/profile` already uses `bg-card` + `buttonVariants`.
  2. Missing tokens: table and helper text: 9× `text-blue-100/xx`, values `text-white` (`:159,169,170`), rules `border-white/5|10` (`:107,120`), arbitrary `min-w-[28rem]` (`:105`).
  3. Missing state token: target verdict `text-green-300` / `text-amber-300` (`:138`); `--success` exists, no `--warning` — research decides: add `--warning` or map to an existing role.
  4. Missing shared component: hand-rolled error block on palette reds (`:83-91`) duplicates `LoadError.astro`; table is hand-rolled (no `ui/table`) — add via `npx shadcn@latest add table` or defer.
  5. Accidental architecture: no guard entry in `scripts/check-ui-literals.mjs`, no `/dev/stats-states` kitchen sink, `/stats` not listed in `AGENTS.md:56`. Entry points are fine (middleware protects `/stats`; failed read → alert with reload; no data → CTA to `/generate`); `loading` is N/A (SSR).
