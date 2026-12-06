---
change_id: collection-ui-contract
title: Collection UI contract
status: archived
created: 2026-12-06
updated: 2026-12-06
archived_at: 2026-12-06T22:26:08Z
---

## Notes

Started via `/10x-ui src/pages/collection.astro` (folder created by `/10x-research`, since `/10x-new` had not been run).

- **View (one):** `src/pages/collection.astro` together with its island `src/components/collection/*` (`CollectionBrowser`, `CollectionCard`, `TagChips`, `shared`).
- **Token source:** `src/styles/global.css`. Values live in `:root` / `.dark` (dark "cosmic" values from `dashboard-ui-contract/tokens.md`) and are published via `@theme inline`. The app runs with `class="dark"`.
- **Components:** `src/components/ui/` (`button.tsx` → `Button` / `buttonVariants`). Add missing ones with `npx shadcn@latest add <name>`.
- **Design-system variant:** existing design system, set up by `dashboard-ui-contract` (AGENTS.md "UI contract"). Extend it: no second palette, no `shadcn init`.
- **Pre-audit baseline:** the hard-coded scan finds 50 hits across the 5 files (page 10, Browser 4, Card 16, TagChips 5, shared 15), with 0 token classes.
