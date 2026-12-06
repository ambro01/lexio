---
date: 2026-12-06T21:38:26+01:00
researcher: Claude (Opus 5.5) for Rafal A
git_commit: d0b9592edd415b28f2c13b4d7807ceb0cf424450
branch: master
repository: lexio
topic: "Two-way UI audit of src/pages/dashboard.astro against the repo's design-system contract"
tags: [research, ui, design-tokens, shadcn, dashboard, global-css, auth-redirect]
status: complete
last_updated: 2026-12-06
last_updated_by: Claude (Opus 5.5)
---

# Research: Two-way UI audit of `src/pages/dashboard.astro`

**Date**: 2026-12-06T21:38:26+01:00
**Researcher**: Claude (Opus 5.5) for Rafal A
**Git Commit**: d0b9592edd415b28f2c13b4d7807ceb0cf424450 (working tree has uncommitted tooling edits under `.claude/` and `CLAUDE.md`, none in `src/`)
**Branch**: master
**Repository**: lexio

## Research Question

Audit the dashboard view in both directions (token/component source → views, view literal → source) and record 3–5 charges (missing tokens, missing shared component, accidental architecture), each with file:line and user impact, as input for `/10x-plan`. Brief from `/10x-ui src/pages/dashboard.astro`.

## Summary

The repo is a **fresh starter with a dead token file**. `src/styles/global.css` carries the full shadcn token set (`:root` light values, `.dark` dark values, published through `@theme inline`), and `src/components/ui/button.tsx` is a token-driven shadcn Button — but no `.astro` page reads a token class or imports `buttonVariants`. The app's actual "cosmic" dark look lives entirely in Tailwind palette classes (`white/10`, `blue-100/80`, `purple-300`) plus one hex utility (`bg-cosmic`). The dashboard scan finds 13 hard-coded-value hits and 0 token classes. Beyond styling, the dashboard is not where a signed-in user lands: sign-in redirects to `/`, which renders the unmodified starter hero. Five charges follow; two more areas are deferred.

## Charges

| #   | Category                                   | Evidence (file:line)                                                                                                                                                                                                                                                                                                                                                                                                                                                              | User impact                                                                                                                                                                                                                           | Fix direction                                                                                                                                                                                                                                                                                 |
| --- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Missing tokens                             | `src/pages/dashboard.astro:9-42` — 13 scan hits: card `border-white/10 bg-white/10 text-white` (l.10), heading gradient `from-blue-200 to-purple-200` (l.11), success `text-green-300` (l.14), body `text-blue-100/80` / `/50` (l.15, 18), link `text-purple-300` ×6 (l.20-35), button `border-white/20 bg-white/10` (l.42); background `bg-cosmic` = hex `#0a0e1a/#0f1529` in `src/styles/global.css:113-115`. Tokens in `global.css:6-111` are read by 0 pages.                 | The dark look exists only as literals, so every new view invents its own shades and a theme change means editing every file; body is `bg-background` = white (`global.css:122`) and only hidden behind `bg-cosmic`.                   | Make the dark palette the token values (the app is dark-only: no `.dark` class is set anywhere in `src`, `Layout.astro:14` `<html lang="en">` has no class) and have the view use `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `text-primary`, `border-border`.    |
| C2  | Missing shared component                   | `src/pages/dashboard.astro:39-46` — "Sign out" is a hand-built `<button>` with palette classes; `src/components/ui/button.tsx:7-37` exports `buttonVariants` (pure cva function, usable from `.astro`) with `focus-visible:ring-ring`. The dashboard file contains 0 `focus` classes.                                                                                                                                                                                             | Keyboard users get only the browser default outline (and `outline-ring/50` from `global.css:119`, against a light `--ring`), so focus is barely visible on the dark card; the button looks nothing like Buttons in the React islands. | `class={buttonVariants({ variant: "outline" or "ghost" })}` on the existing `<button>` (no React island needed).                                                                                                                                                                              |
| C3  | Missing shared component / hierarchy       | `src/pages/dashboard.astro:19-38` — six destinations (Nowa lekcja, Dodaj słowo, Kolekcja, Powtórka, Statystyki, Profil) are identical `text-sm text-purple-300 hover:underline` links, no focus style; `src/components/Topbar.astro` exists but is imported only by `Welcome.astro:2`, by no page.                                                                                                                                                                                | The main daily action (Powtórka) and the main post-lesson action (Nowa lekcja) weigh the same as Profil/Statystyki; small purple text links are weak tap targets on mobile.                                                           | Primary actions as `buttonVariants` links (`asChild`-equivalent: class on `<a>`), secondary ones as `variant: "link"`/`ghost`; decide in plan whether a card component (`npx shadcn@latest add card`) is warranted.                                                                           |
| C4  | Accidental architecture (entry point)      | `src/pages/api/auth/signin.ts:19` redirects to `/`; `src/pages/index.astro:5-7` renders `Welcome.astro`, whose hero says "10x Astro Starter" and "A production-ready starter…" (`Welcome.astro:23-27`) with Sign In/Sign Up buttons. `scripts/smoke.mjs:63` asserts `location: "/"` for sign-in.                                                                                                                                                                                  | A signed-in user lands on the starter template's marketing hero, not on their dashboard; the dashboard is reachable only via the small "Dashboard" link in the Topbar.                                                                | Redirect sign-in to `/dashboard` (update `smoke.mjs:63`), and/or redirect a signed-in visitor of `/` to `/dashboard`. Restyling `/` itself is deferred (see D2).                                                                                                                              |
| C5  | Accidental architecture (content + states) | `src/pages/dashboard.astro:18` dev copy "This page is only for authenticated users."; English strings at l.12, 14, 16, 44 next to Polish link labels l.21-36; `src/layouts/Layout.astro:10` default title "10x Astro Starter", `:14` `lang="en"` while the PRD persona is Polish-speaking (`context/foundation/prd.md:29`) and all feature pages use Polish titles (`add.astro:19`, `review.astro:27`, …). The view renders no user data, so it has no empty/loading/error state. | The screen reads as a scaffold, mixes languages, and screen readers announce Polish labels with English pronunciation.                                                                                                                | Polish copy, `lang="pl"`, remove dev text. Whether the dashboard should show data (e.g. due-card count via `loadReviewQueue`, `src/lib/services/review.service.ts:78`) is a **product decision for the plan** — it is what makes the empty/loading/error cells of the 7-state matrix non-N/A. |

### Deferred

- **D1 — Other views use palette classes too.** Scan counts (palette-class hits only): `stats.astro` 27, `collection.astro` 10, `generate.astro` 7, every `auth/*.astro` 7-11, React islands up to 45 (`LessonGenerator.tsx`). Reason: one view per change (10x-ui rule); they inherit the tokens once C1 lands and get their own changes. Note: changing token _values_ (C1) does not alter these views, because they read no tokens.
- **D2 — Landing page `/` (`Welcome.astro`).** Starter hero with orbs/star field (`Welcome.astro:6-13`, inline `rgba()` style). Reason: a landing page gets its own change; C4 only fixes where signed-in users go.
- **D3 — `Banner.astro:29-43`** hard-codes hex light colours for config warnings. Reason: shared by every page via `Layout.astro:22-35`, not part of the dashboard's own markup; should map to `destructive`/a warning token in a later change.

## Detailed Findings

### Source → views

- Token source: `src/styles/global.css:6-39` (`:root`), `:41-73` (`.dark`), `:75-111` (`@theme inline` publishing `--color-*` and `--radius-*`). The split is correct (values in `:root`/`.dark`, references in `@theme inline`), so no dark-mode wiring bug in the file itself.
- `@custom-variant dark (&:is(.dark *))` at `global.css:4`; searching `src` for `class="dark` / `classList.add("dark"` returns nothing → `.dark` values are never active.
- Base layer `global.css:117-124` applies `border-border outline-ring/50` and `bg-background text-foreground` (light values) globally.
- Components: `src/components/ui/` holds `button.tsx` and `LibBadge.astro`. `components.json` configures shadcn (`style: new-york`, `baseColor: neutral`, `cssVariables: true`, `ui` alias `@/components/ui`). `AGENTS.md:44` documents `npx shadcn@latest add <name>`.
- Token-class usage (bg/text/border/ring + role name): 0 in every file under `src/pages/**/*.astro` and every non-`ui` component; 26 in `button.tsx`. `button.tsx` is imported by 12 React components (auth/SubmitButton, collection ×4, lesson ×4, manual/AddWord, profile/ProfileForm, review/ReviewSession) and by 0 `.astro` files. Because islands pass palette classes via `className`, the Button's own token look is mostly overridden there (not verified per call site).

### View → source (13 scan hits)

| Line   | Literal                                         | Should be                                                                       |
| ------ | ----------------------------------------------- | ------------------------------------------------------------------------------- |
| 9      | `bg-cosmic` (hex in global.css)                 | `bg-background` (dark value in token)                                           |
| 10     | `border-white/10 bg-white/10 text-white`        | `border-border bg-card text-card-foreground`                                    |
| 11     | `from-blue-200 to-purple-200` gradient text     | `text-foreground` heading (or a `primary` accent)                               |
| 14     | `text-green-300` success                        | no success token exists → add `--success` or reuse `primary`; decision for plan |
| 15, 18 | `text-blue-100/80`, `/50`                       | `text-muted-foreground`                                                         |
| 16     | `text-white`                                    | `text-foreground`                                                               |
| 20-35  | `text-purple-300` ×6                            | `buttonVariants(...)` / `text-primary`                                          |
| 42     | `border-white/20 bg-white/10 hover:bg-white/20` | `buttonVariants({ variant: "outline" })`                                        |

### Agent rules

- `CLAUDE.md` points to `README.md`; `AGENTS.md:43-44` mentions `cn()` and `shadcn add`. No rule invites one-off/arbitrary values, and no rule says "tokens only in views" — the guard is missing, not contradicted.

### Tooling for the gate and guard

- No Playwright or screenshot runner (no `playwright.config.*`, no `tests/`/`e2e/`) → visual gate = a kitchen-sink page plus manual screenshots (desktop + one mobile width).
- Husky pre-commit runs `lint-staged` (`.husky/pre-commit`; `package.json:66-72`: `eslint --fix` on `*.{ts,tsx,astro}`) → a hard-coded-value check scoped to `dashboard.astro` can be wired there or as an npm script in CI (`.github/workflows/ci.yml` runs lint/check/build/smoke per `roadmap.md:77`).
- `scripts/smoke.mjs:39-67` covers `/` 200, `/dashboard` 302 anonymous / 200 signed in, sign-in → `/` (l.63). C4 must update l.63.

## Code References

- `src/pages/dashboard.astro:1-49` — the view
- `src/styles/global.css:4,6-111,113-115,117-124` — dark variant, tokens, `bg-cosmic`, base layer
- `src/components/ui/button.tsx:7-37` — `buttonVariants`
- `src/components/Topbar.astro:1-33` — unused-by-pages nav bar, palette classes
- `src/layouts/Layout.astro:10,14` — default title, `lang="en"`
- `src/pages/api/auth/signin.ts:19` — redirect to `/`
- `src/pages/index.astro:1-7`, `src/components/Welcome.astro:23-27` — starter hero
- `src/middleware.ts:4,18-21` — `/dashboard` protected, anonymous → `/auth/signin` (entry point correct)
- `scripts/smoke.mjs:63,65` — sign-in redirect and dashboard assertions
- `src/lib/services/review.service.ts:74-90` — `loadReviewQueue` (possible data source for a due count)

## Architecture Insights

- Logged-out access is already handled: middleware redirects anonymous `/dashboard` to sign-in (`middleware.ts:18-21`, smoke l.40, 67). Direct-link access when signed in works. The architecture gap is the post-sign-in landing (C4), not the guard.
- Pages follow a common shell: `bg-cosmic` full-screen + glass card `border-white/10 bg-white/10 backdrop-blur-xl` + gradient heading + "← Dashboard" link (`review.astro:28-36`, same in add/collection/generate/profile/stats). Once the dashboard uses tokens, this shell is the natural candidate for a shared layout/card component — but extracting it for all pages is D1 scope.
- Since the app is dark-only today, the cheapest correct token move is either (a) put the dark values into `:root` or (b) set `class="dark"` on `<html>` in `Layout.astro` and tune `.dark`. (b) keeps a future light theme possible but makes the `.dark` values the ones every view sees — including any island that already uses `Button` defaults. Plan should pick one.

## Historical Context (from prior changes)

- `context/archive/2026-11-03-openrouter-generation-spike/plan.md:179-183` — dashboard got its first feature link ("Generowanie fiszek (test)"); later changes each appended one link (`…paste-text-generation/plan.md:268-272` renamed to "Nowa lekcja"; profile change added "Profil" per its plan l.144; collection change added "Kolekcja"). Supported: the link row grew feature-by-feature, which is the C3 shape.
- No archived change touched `global.css` tokens or set a design direction (searched `context/archive/**` for `dashboard`, `cosmic`, `token`, `global.css`).

## Related Research

Not applicable — no earlier UI research in `context/changes/**` or `context/archive/**`.

## Open Questions (for /10x-plan, not blocking research)

1. Token placement for the dark look: dark values in `:root` vs `class="dark"` on `<html>`.
2. Should the dashboard show data (due-card count / "start review" CTA)? Decides whether empty/loading/error are real states or N/A.
3. Success colour (C1 l.14): add a `--success` token or reuse an existing role.
4. Guard form: lint-staged/CI grep script vs. rule-only.
