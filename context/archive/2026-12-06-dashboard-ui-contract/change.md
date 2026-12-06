---
change_id: dashboard-ui-contract
title: Dashboard UI contract
status: archived
created: 2026-12-06
updated: 2026-12-06
archived_at: 2026-12-06T22:23:03Z
---

## Notes

Started via `/10x-ui src/pages/dashboard.astro`.

- **View (one):** `src/pages/dashboard.astro`
- **Token source:** `src/styles/global.css` — values in `:root` / `.dark`, published via `@theme inline` as `--color-*`.
- **Components:** `src/components/ui/` (shadcn; currently only `button.tsx` → `buttonVariants`). Add missing ones with `npx shadcn@latest add <name>`.
- **Design-system variant:** fresh starter with a dead token file — tokens exist but 0 views read them (palette classes everywhere). Phase 1 = make the dashboard read the existing tokens; only then pick dark/"cosmic" values (likely move them into `.dark` and set the class), not a second palette or a new `shadcn init`.
- **Pre-audit baseline:** hard-coded scan on `dashboard.astro` = 13 hits (lines 10–42); token classes = 0; `bg-cosmic` (`global.css:114`) is a hex literal outside the token system.
- **Pre-audit charges (to confirm in research):** palette-class colors instead of tokens; hand-built Sign out button without focus-visible; six equal-weight nav links, unused `Topbar.astro`; sign-in redirects to `/` (starter `Welcome`) instead of `/dashboard`; dev copy + EN/PL mix + `lang="en"` / "10x Astro Starter" title, no data → no empty/loading states.
