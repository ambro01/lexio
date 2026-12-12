---
change_id: landing-ui-contract
title: Landing UI contract
status: archived
created: 2026-12-08
updated: 2026-12-12
archived_at: 2026-12-12T19:44:17Z
---

## Notes

UI change opened from `/10x-ui src/pages/index.astro`.

- **View (one):** `/` — `src/pages/index.astro` → `src/components/Welcome.astro`, `src/components/Topbar.astro` (Topbar is imported only by Welcome). Seen only by anonymous visitors: signed-in `/` redirects to `/dashboard` (`src/middleware.ts:180`). This is landing deferral D2 from `dashboard-ui-contract`.
- **Token source:** `src/styles/global.css` (`:root` / `.dark`, published by `@theme inline`; `bg-cosmic` utility); components in `src/components/ui` (`buttonVariants` for links in `.astro`).
- **Contract variant:** existing design system — extend it (rules in `AGENTS.md` "UI contract"); no new palette, no `shadcn init`.
- **Hardcoded-value scan baseline (2026-12-08):** `index.astro` 0, `Welcome.astro` 20 lines, `Topbar.astro` 7 lines — 27 total; 0 token classes, 0 `ui/` imports.
- **Candidate charges (to confirm in research):**
  - C1 accidental architecture — starter copy "10x Astro Starter" hero + Auth/Stack/DX feature cards, English on a `lang="pl"` page (`Welcome.astro:22-27`, `:62-109`); visitor never learns what Lexio does.
  - C2 missing tokens — purple/blue orbs with arbitrary sizes/blur (`:7-9`), inline `rgba()` star field (`:14`), gradient h1 `from-blue-200 via-purple-200 to-pink-200` (`:22`), palette text/CTA/card classes (`:25-107`).
  - C3 missing shared component — hand-built CTA links (`:29-40`) instead of `buttonVariants`, no `focus-visible`; three copied cards (`:46`, `:68`, `:91`) instead of the `bg-card border-border` pattern.
  - C4 accidental architecture — `Topbar.astro:5-19` signed-in branch is dead on `/`; anonymous branch shows "Not signed in" and duplicates the hero CTAs; 7 palette classes.
- **Open decisions for plan:** remove vs tokenize Topbar; keep orbs/star field as token-driven decoration or drop; hero copy (source: `context/foundation/prd.md`). States: empty/loading likely N/A (static page); disabled/error to resolve (config `Banner` from `Layout`).
- **Gate / guard:** kitchen sink `/dev/landing-states`; extend `FILES` in `scripts/check-ui-literals.mjs`; update `AGENTS.md` "UI contract".
- **Follow-up:** tokenize `src/components/Banner.astro` — shared by every page through `Layout`, colours are hex literals in a scoped `<style>`.
- **Follow-up:** translate and tokenize the auth pages (`src/pages/auth/*.astro`) — English copy with palette classes.
