---
date: 2026-12-08T22:18:45+01:00
researcher: Claude (Opus 5.5)
git_commit: b345355
branch: master
repository: lexio
topic: "Landing UI contract — audit of `/` (index.astro → Welcome.astro, Topbar.astro) against the existing design-system contract"
tags: [research, codebase, ui-contract, landing, Welcome, Topbar, tokens]
status: complete
last_updated: 2026-12-08
last_updated_by: Claude (Opus 5.5)
---

# Research: Landing UI contract

**Date**: 2026-12-08T22:18:45+01:00
**Researcher**: Claude (Opus 5.5)
**Git Commit**: b345355 (uncommitted: this change folder, `.claude/launch.json`)
**Branch**: master
**Repository**: lexio

## Research Question

From `change.md` (opened by `/10x-ui src/pages/index.astro`): confirm or correct the four candidate charges C1–C4 for the landing view `/`, check the hardcoded-value baseline, and set out the facts the plan needs: token source, shared components, states, the guard and the AGENTS.md rule, plus the open decisions (Topbar, decoration, copy).

## Summary

All four charges hold. The one correction is the redirect anchor: it is `src/middleware.ts:19-20`, not `:180`, because the file has 30 lines.

- **C1 (copy/architecture):** the hero and all three feature cards are still the "10x Astro Starter" content in English (`Welcome.astro:22-27`, `:62-64`, `:85-87`, `:107-109`), on a page with `lang="pl"` (`Layout.astro:14`). The PRD gives what the copy should say (`prd.md:21-25`).
- **C2 (tokens):** running the guard's own regex over the three files finds 20 lines / 40 matches in `Welcome.astro`, 7 lines / 13 matches in `Topbar.astro` and 0 in `index.astro`. That confirms the 27-line baseline. The view has 0 `ui/` imports. The tokens it needs already exist (`global.css:44-78`, published at `:80-118`, plus `bg-cosmic` at `:120-122`).
- **C3 (shared component):** the CTAs are hand-built `<a>` elements with no `focus-visible` (`Welcome.astro:29-40`), whereas `buttonVariants` carries the focus ring (`button.tsx:8`). The three feature cards are copies of one glass block (`:46`, `:68`, `:91`), where the contract card is `bg-card text-card-foreground border-border` (`DashboardView.astro:29`).
- **C4 (architecture):** `Topbar` is imported only by `Welcome.astro:2`. Its signed-in branch (`Topbar.astro:6-19`) cannot render on `/`, because middleware redirects a signed-in user away first (`middleware.ts:19-20`). Its anonymous branch shows "Not signed in" and repeats the hero CTAs (`Topbar.astro:22-29` vs `Welcome.astro:29-40`).

What a change of this kind needs, from the precedent set by four archived `*-ui-contract` changes:

- a dev-only kitchen sink at `/dev/landing-states`;
- the view's files added to `FILES` in `scripts/check-ui-literals.mjs:7-28` **and** to the lint-staged glob in `package.json:74`;
- an update to AGENTS.md "UI contract" `:56`.

## Detailed Findings

### The view and its reachability

- `src/pages/index.astro:1-8` only wraps `<Welcome />` in `Layout`. It contains no logic and no literals.
- `src/middleware.ts:18-21` redirects `/` to `/dashboard` when `context.locals.user` is set. This is an exact match on `pathname === "/"`. So `Welcome` only renders for anonymous visitors, and for every visitor when Supabase is not configured (`:9-16` sets `user = null`).
- **Correction to `change.md`:** it cites `src/middleware.ts:180`, but the file has 30 lines. The redirect is at `:19-20`.
- `Topbar` has exactly one importer, `Welcome.astro:2`. I grepped `src` for `Topbar`, and the dashboard archive confirms it (`dashboard research.md:36`).

### C1 — starter copy (accidental architecture): confirmed

- **Hero:** `Welcome.astro:22-27` has the h1 "10x Astro Starter" and the subtitle "A production-ready starter with authentication…".
- **Cards:** the three cards are "Authentication Ready", "Modern Stack" and "Developer Experience" (`:62-64`, `:85-87`, `:107-109`). They describe the starter template, not the product.
- **Language:** `Layout.astro:14` sets `lang="pl"`. The dashboard change required Polish copy (`dashboard plan-brief.md:35`).
- **Source for new copy:** `prd.md:21-25` (Vision: English words with Polish translations, AI flashcards from lesson PDFs and pasted text, spaced review) and `prd.md:27-30` (persona).
- **Access rule:** `prd.md:150` says an unauthenticated user sees only the sign-in / sign-up screen. A landing page that explains the product and links to both is consistent with that.
- **Adjacent, out of scope:** `/auth/signin` and `/auth/signup`, where the CTAs lead, are also English and use palette classes (`signin.astro:8-24`; `signup.astro:8-18`). The visitor will meet English one click after a Polish landing.

### C2 — missing tokens: confirmed, baseline verified

I ran the guard's regex (copied from `check-ui-literals.mjs:29-35`) over the three files.

| File            | Lines | Matches |
| --------------- | ----- | ------- |
| `index.astro`   | 0     | 0       |
| `Welcome.astro` | 20    | 40      |
| `Topbar.astro`  | 7     | 13      |

`Welcome.astro`, by kind:

- **Orbs** (`:7-9`): palette classes `bg-purple-500/20`, `bg-blue-500/15` and `bg-indigo-400/10`, plus arbitrary `h-[…px] w-[…px]` and `blur-[…px]`.
- **Star field** (`:14`): inline `style` with three `rgba(255,255,255,…)` radial gradients and px sizes and positions. The regex counts `rgba(`, but not px values inside a `style` attribute.
- **Gradient h1** (`:22`): `from-blue-200 via-purple-200 to-pink-200`.
- **Text:** `text-blue-100/70`, `text-blue-100/60` and `text-white` (`:25`, `:62-63`, `:85-86`, `:107-108`).
- **CTA colours** (`:31`, `:37`): `bg-purple-600`, `hover:bg-purple-500` and `border-white/20`.
- **Glass cards** (`:46`, `:68`, `:91`): `border-white/10 bg-white/5`.
- **Icons:** `text-purple-300` (`:57`, `:79`, `:102`).

What the tokens already provide (`global.css`):

- **Role values under `.dark`** (`:44-78`):
  - `--primary` is purple, `oklch(0.827 0.119 306.383)` (`:51`).
  - `--muted-foreground` is a translucent blue-white (`:56`).
  - `--card` and `--border` are white at 10% (`:47`, `:62`).
  - `--muted` is white at 5% (`:55`). It was derived from these exact landing cards (`dashboard tokens.md:22`).
- **`bg-cosmic`** (`:120-122`) is already a token gradient, and the root container uses it (`Welcome.astro:5`).
- **Gaps:** no token exists for decorative glow colours, a gradient heading, or orb sizes and blur. If decoration stays, it needs either new tokens or role colours such as `bg-primary/20` together with non-arbitrary sizes. That choice is for the plan.

### C3 — missing shared component: confirmed

- The CTAs (`Welcome.astro:29-40`) are hand-built `<a>` elements with no `focus-visible` classes.
- `buttonVariants` (`button.tsx:7-33`) includes `focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]` (`:8`). It offers `default`, `outline`, `ghost` and `link` variants and an `lg` size.
- `.astro` usage follows a set precedent: `class:list={cn(buttonVariants({ size: "lg" }), "w-full sm:w-auto")}` (`DashboardView.astro:27`, `:53`). AGENTS.md requires `buttonVariants` for links in `.astro` (`AGENTS.md:53`).
- The cards are three hand-copied blocks (`:46-66`, `:68-89`, `:91-111`) that differ only in icon, title and text. The contract pattern is `bg-card text-card-foreground border-border … rounded-2xl border` (`DashboardView.astro:29`).
- `src/components/ui` has no Card component; it holds `LibBadge.astro`, `badge.tsx`, `button.tsx`, `input.tsx` and `textarea.tsx`. Earlier changes used role classes directly rather than adding a Card.

### C4 — Topbar (accidental architecture): confirmed

- The signed-in branch (`Topbar.astro:6-19`, with email, Dashboard and Sign out) is dead code on `/` because of the redirect at `middleware.ts:19-20`.
- The anonymous branch (`:20-31`) shows the status "Not signed in", which says nothing about the product, plus Sign in / Sign up links that repeat the hero CTAs.
- The file has 7 offending lines (13 matches): `border-white/10 bg-white/5 text-white/80`, `text-blue-100/70` and `text-purple-300`. Its links have no `focus-visible` styling.
- Removing it touches only `Welcome.astro:2,18`, because it has no other importer.

### States (7-state matrix)

The precedent defines seven states, each either shown or marked N/A with a reason (`dashboard plan.md:200-201`):

| State                 | What applies to `/`                                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| default               | Applies.                                                                                                                                 |
| hover / focus-visible | Apply to the CTAs. Show them with static classes, e.g. `focusRing = "border-ring ring-ring/50 ring-3"` (`dashboard-states.astro:27-34`). |
| disabled              | No control on `/` is ever disabled, so N/A on the live page; at most a reference rendering, as on the dashboard.                         |
| empty / loading       | N/A: the page is static, with no data and no client fetch. `index.astro` has no frontmatter logic.                                       |
| error                 | Unresolved (see below).                                                                                                                  |

**Error state:** the page's only error surface is the config `Banner` that `Layout` renders for each missing config (`Layout.astro:22-35`).

- `Banner.astro:27-41` styles its variants with hex literals in a scoped `<style>`.
- `Banner` is shared by every page through `Layout`, and neither it nor `Layout` is in `FILES` (`check-ui-literals.mjs:7-28`).
- The plan has to choose: show the Banner as the landing's error state as it is, or put Banner on tokens. Tokenizing a shared component widens the scope beyond one view.

### Guard and rule touchpoints

- **`FILES` list:** `scripts/check-ui-literals.mjs:7-28` holds 20 entries. The landing would add `src/pages/index.astro`, `src/components/Welcome.astro`, `src/components/Topbar.astro` (if kept) and `src/pages/dev/landing-states.astro`. The header comment names the cleaned views (`:1`) and should list the landing too.
- **lint-staged glob:** `package.json:74` has a separate glob that must be extended in step. `change.md` does not mention it.
- **AGENTS.md:** `:56` lists the four kitchen sinks and what `check:ui-literals` covers. Add `/dev/landing-states` and "landing" there.
- **Guard blind spot** (`dashboard reviews/impl-review.md:76-82`, F5): the regex misses `-[3em]`, `-[50%]` and `bg-[var(--x)]`. It also does not catch px sizes inside an inline `style`. The `Welcome.astro:14` star field would pass the guard once its `rgba()` is gone, so check by hand.
- **Kitchen-sink guard pattern** (`dashboard-states.astro:8-14`): `const enabled = import.meta.env.DEV; if (!enabled) Astro.response.status = 404;`, with no frontmatter `return` because it breaks a lint rule.

## Code References

- `src/pages/index.astro:1-8` — the page, wraps `Welcome` in `Layout`
- `src/components/Welcome.astro:5-15` — `bg-cosmic` root, orbs and the inline `rgba()` star field
- `src/components/Welcome.astro:22-41` — gradient h1, starter copy and hand-built CTAs
- `src/components/Welcome.astro:45-112` — three copied glass feature cards
- `src/components/Topbar.astro:6-31` — dead signed-in branch and anonymous "Not signed in" bar
- `src/middleware.ts:18-21` — redirect of a signed-in user from `/` to `/dashboard`
- `src/layouts/Layout.astro:14,22-35` — `lang="pl" class="dark"`, config `Banner`
- `src/components/Banner.astro:27-41` — hex-literal variants (shared, outside the guard)
- `src/styles/global.css:44-78,80-118,120-122` — `.dark` values, `@theme inline`, `bg-cosmic`
- `src/components/ui/button.tsx:7-33` — `buttonVariants` with the focus-visible ring
- `src/components/dashboard/DashboardView.astro:27-29,53` — `buttonVariants` in `.astro`, the contract card classes
- `src/pages/dev/dashboard-states.astro:8-14,27-50` — dev-only guard, static hover/focus classes, matrix list
- `scripts/check-ui-literals.mjs:7-35` — FILES and LITERAL regex
- `package.json:74-76` — lint-staged glob for the guard
- `AGENTS.md:50-58` — "UI contract" rule
- `context/foundation/prd.md:21-30,150` — product vision, persona and unauthenticated access

## Architecture Insights

- The contract's components are role classes plus `buttonVariants`. There is no Card component, and earlier changes did not add one.
- `bg-cosmic` is the shared page background across every app page and all five auth pages, so the landing's root background already conforms. The off-contract parts are the decoration layered on top and the content.
- `.dark` cards and muted surfaces are translucent (`global.css:47,55`). Precedent uses `bg-background/80` where opacity matters (`AGENTS.md:57`).
- Topbar was a starter artifact. In-app navigation now lives in `DashboardView`, and nothing else uses Topbar.

## Historical Context (from prior changes)

- `context/archive/2026-12-06-dashboard-ui-contract/research.md:43` — **D2** deferred the landing: "a landing page gets its own change". Supported; this change is that one.
- `…/dashboard-ui-contract/research.md:36` — Topbar is imported only by `Welcome.astro:2`. Still true at b345355.
- `…/dashboard-ui-contract/research.md:37` — C4 put the hero copy at `Welcome.astro:23-27`. Still accurate within ±1 line; the h1 opens at `:22`.
- `…/dashboard-ui-contract/plan.md:31,137` — "anonymous visitors still see it unchanged" and the redirect behaviour. Both still hold; the redirect is in middleware (`impl-review.md:37-43`, F2).
- `…/dashboard-ui-contract/tokens.md:22` — `--muted` derives from the landing's `bg-white/5` cards, so the replacement token is already chosen for that value.
- `…/dashboard-ui-contract/plan.md:200-201` — the 7-state N/A reasoning (SSR means no loading state; no control ever disabled).
- `context/archive/2026-12-08-generate-ui-contract/research.md:48` — D1 lists `Welcome.astro` among the remaining glass shells.
- Review lessons that apply:
  - Check focus rings by looking at them: `overflow-hidden` clipped a ring (collection F1, `impl-review.md:27-35`). `Welcome.astro:5` has `overflow-hidden` on the root, so CTA rings need a visual check.
  - Avoid duplicate ids on kitchen-sink pages (add-word F2, generate F1).
  - Outline buttons look dimmer under `.dark`; this was accepted (dashboard F3).
- `context/foundation/lessons.md`: neither entry (lodash; commit tooling separately) is UI-specific. The second applies: keep `.claude/launch.json` out of phase commits.

## Related Research

- `context/archive/2026-12-06-dashboard-ui-contract/research.md`
- `context/archive/2026-12-06-collection-ui-contract/research.md`
- `context/archive/2026-12-08-add-word-ui-contract/research.md`
- `context/archive/2026-12-08-generate-ui-contract/research.md`

## Open Questions (decisions for /10x-plan)

1. **Topbar:** delete it (the evidence favours this: one importer, a dead branch, duplicate CTAs), or rebuild it on tokens as a slim brand bar.
2. **Decoration:** keep the orbs and star field, expressed as role colours such as `bg-primary/20` without arbitrary px, which may need a new token or `@utility`, or drop them and rely on `bg-cosmic`.
3. **Hero copy and feature cards:** write Polish copy from `prd.md:21-30`. Three cards would map naturally to PDF/text → AI flashcards, spaced review, and progress statistics. Product wording is the user's decision.
4. **Gradient h1:** no gradient-text token exists. Use plain `text-foreground` or `text-primary`, or add a token-based `@utility`.
5. **Error state:** treat the config `Banner` as-is as the landing's error state, or put Banner on tokens, which is shared scope (every page).
6. **Auth pages stay English and on palette classes** (`signin.astro`, `signup.astro`). This change does not cover them; a follow-up should.
