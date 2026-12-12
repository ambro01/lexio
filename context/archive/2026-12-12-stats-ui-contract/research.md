---
date: 2026-12-12T22:22:48+01:00
researcher: Claude (Opus 5.5)
git_commit: 1ff9c72
branch: master
repository: lexio
topic: "Stats UI contract — audit of `/stats` (stats.astro) against the existing design-system contract"
tags: [research, codebase, ui-contract, stats, tokens]
status: complete
last_updated: 2026-12-12
last_updated_by: Claude (Opus 5.5)
---

# Research: Stats UI contract

**Date**: 2026-12-12T22:22:48+01:00
**Researcher**: Claude (Opus 5.5)
**Git Commit**: 1ff9c72 (uncommitted: this change folder, `.claude/launch.json`)
**Branch**: master
**Repository**: lexio

## Research Question

From `change.md` (opened by `/10x-ui src/pages/stats.astro`):

- confirm or correct the five candidate charges C1–C5 for `/stats`;
- check the hard-coded-value baseline;
- set out the facts the plan needs: the token for every literal, shared components, the 7-state matrix, how a kitchen sink can render the view, the guard and the AGENTS.md rule;
- resolve or frame the open decisions (warning token, `ui/table`).

Scope: one view, `src/pages/stats.astro` (178 lines), and the shared files it could read. Researched locally (single file, prior UI-contract changes give the precedent); no sub-agents.

## Summary

All five charges hold. One correction to `change.md`:

**Correction (count):** the guard's regex (`scripts/check-ui-literals.mjs:36-42`) gives **28 matches on 22 lines** in `stats.astro` on 2026-12-12; `change.md` gave lines only. `text-blue-100/xx` occurs on 9 lines (`:93,103,106,123,134,156,158,165,167`), `text-white` on 4 (`:73,159,169,170`), `text-purple-300` on 3 (`:78,88,95`).

The charges in short:

- **C1 (tokens, page frame):** glass card, gradient `<h1>`, palette back link (`stats.astro:73,75,78`). The cleaned sibling `/profile` uses `bg-card text-card-foreground border-border`, `text-foreground` and `buttonVariants({ variant: "ghost", size: "sm" })` (`profile.astro:32-35`).
- **C2 (tokens, table and text):** helper text `text-blue-100/xx` (9 lines), values `text-white` (3 spans `:159,169,170`), table rules `border-white/10` / `border-white/5` (`:107,120`), arbitrary `min-w-[28rem]` (`:105`). Every role needed exists in `global.css:44-78`; `min-w-[28rem]` has a scale equivalent in Tailwind v4 (`min-w-md` = `--container-md` = 28rem; `tailwindcss ^4.2.4`, `package.json:41`).
- **C3 (state token):** the target verdict is `text-green-300` / `text-amber-300` (`:138`). `--success` exists (`global.css:60`); there is **no** warning role, and `review-ui-contract` rejected adding one (`context/archive/2026-12-12-review-ui-contract/plan.md:58,68`).
- **C4 (shared component):** the error block (`:83-91`) is a hand copy of `LoadError.astro` on palette reds; `LoadError` has the same shape (`role="alert"`, message, "Odśwież stronę" link) on `destructive` tokens and `buttonVariants({ variant: "link" })` (`LoadError.astro:15-21`). The table is hand-rolled, but no `ui/table` exists and the repo's other tables are plain `<table>` on dev pages (see Detailed Findings) — not a duplicate of an existing component.
- **C5 (architecture, contract coverage):** `/stats` is absent from guard `FILES` (`check-ui-literals.mjs:7-35`), from the lint-staged guard glob (`package.json:67-75`) and from the AGENTS.md kitchen-sink list (`AGENTS.md:56`); there is no `/dev/stats-states` (`src/pages/dev/` holds 7 `*-states.astro`, none for stats). All view logic sits inline in the page frontmatter (`stats.astro:10-68`), so a sink cannot render the states without extracting a view component.

## Charges

| #   | Charge                                                                       | Verdict                                                   | Anchors                                                                                 |
| --- | ---------------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| C1  | Missing tokens: page frame (glass card, gradient heading, palette back link) | Confirmed (6 guard matches / 3 lines)                     | `stats.astro:73,75,78`; precedent `profile.astro:32-35`                                 |
| C2  | Missing tokens: table, helper text, values, arbitrary width                  | Confirmed (helper 9 lines, values 3, rules 2, width 1)    | `stats.astro:93-170`; `global.css:44-78`                                                |
| C3  | Missing state token: target verdict on green/amber palette                   | Confirmed; no warning role exists — decision 1            | `stats.astro:138`; `global.css:60`; `review-ui-contract/plan.md:58,68`                  |
| C4  | Missing shared component: hand-rolled error block duplicates `LoadError`     | Confirmed for the error block; table part not a duplicate | `stats.astro:83-91`; `LoadError.astro:15-21`                                            |
| C5  | No guard entry, no lint-staged entry, no kitchen sink, view logic inline     | Confirmed                                                 | `check-ui-literals.mjs:7-35`; `package.json:67-75`; `AGENTS.md:56`; `stats.astro:10-68` |

User impact, one line each:

- C1: from the dashboard link "Statystyki" (`DashboardView.astro:23`) the user lands on a page with a different card, heading and link style than `/profile`, `/review` and the dashboard.
- C2: label, value and target hierarchy depend on ad-hoc blue/white opacities rather than `foreground`/`muted-foreground`, so a token change skips `/stats`.
- C3: "osiągnięty" / "poniżej celu" use colours outside the system; amber is the only place in signed-in views that colour appears after the review cleanup.
- C4: a failed read looks different here than the same failure on `/collection` and `/profile`.
- C5: nothing stops the next agent from re-adding palette classes to `/stats`, and its states cannot be seen without real data in Supabase.

## Detailed Findings

### View structure

- Frontmatter (`stats.astro:1-68`): SSR read through `getQualityStats` with a structured `stats_page_failed` log; `stats` is `null` with no client or on a thrown error (`:10-23`). Helpers `percent`, `reachesTarget`, `rateText`, `shareText` (`:26-42`); `rows` built from `lesson`, `lessonByModel` (nested) and `manual` (`:53-63`); `periods` `all` / `recent` (`:65-68`).
- Markup (`:71-178`): frame `bg-cosmic min-h-screen p-4` (`:72`) and one `max-w-3xl` card (`:73`); header `<h1>` + back link (`:74-81`); three branches:
  - **error** `!stats` (`:82-91`): `role="alert"` block with "Nie udało się wczytać statystyk." and a reload link.
  - **empty** `!stats.hasData` (`:92-99`): one paragraph with a CTA link to `/generate`.
  - **data** (`:100-174`): quality table in `overflow-x-auto` (`:102-153`), "Przyjęte bez poprawek" list (`:155-162`), "Dobór słów" list (`:164-173`).
- Interactive elements: three links only (back `:78`, reload `:88`, CTA `:95`). No buttons, inputs or client islands.
- Entry points: `/stats` is in `PROTECTED_ROUTES` (`src/middleware.ts:4`), so anonymous users are redirected; the dashboard links to it (`DashboardView.astro:23`).

### Token mapping (literal → existing role)

Tokens in `src/styles/global.css`: `.dark` values `:43-78`, published by `@theme inline` `:80-118`. The app runs dark (`AGENTS.md:52`).

| Literal (anchor)                                                             | Role available                                                                  | Precedent                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------- |
| card `border-white/10 bg-white/10 text-white backdrop-blur-xl` (`:73`)       | `bg-card text-card-foreground border-border` (`--card` `:47`, `--border` `:62`) | `profile.astro:32`                        |
| `<h1>` gradient `from-blue-200 to-purple-200 … text-transparent` (`:75`)     | `text-foreground`                                                               | `profile.astro:34`                        |
| back link `text-purple-300 hover:underline` (`:78`)                          | `buttonVariants({ variant: "ghost", size: "sm" })`                              | `profile.astro:35`; rule `AGENTS.md:53`   |
| error block `border-red-500/30 bg-red-900/30 text-red-300` + link (`:84,88`) | `LoadError` component (whole block)                                             | `profile.astro:42`, `LoadError.astro`     |
| empty CTA `text-purple-300 hover:underline` (`:95`)                          | `buttonVariants({ variant: "link", size: "sm" })` or `text-primary`             | `LoadError.astro:19`                      |
| helper/labels `text-blue-100`, `/80`, `/70`, `/60` (9 lines)                 | `text-muted-foreground` (`:56`); section `<h2>` could be `text-foreground`      | `CollectionBrowser.tsx:69`                |
| values `text-white` (`:159,169,170`)                                         | `text-foreground`                                                               | `profile.astro:34`                        |
| table rules `border-white/10` (`:107`), `border-white/5` (`:120`)            | `border-border` (header), `border-border/50` (rows)                             | role opacity modifier, as `bg-primary/20` |
| `min-w-[28rem]` (`:105`)                                                     | `min-w-md` (Tailwind v4 container scale, 28rem)                                 | —                                         |
| verdict `text-green-300` (`:138`)                                            | `text-success` (`:60`)                                                          | `ReviewSession.tsx` after cleanup         |
| verdict `text-amber-300` (`:138`)                                            | **no warning role** — decision 1                                                | `review-ui-contract/plan.md:58`           |

The verdict does not rely on colour alone: the text carries "✓ osiągnięty" / "✗ poniżej celu" (`:140`), so mapping "below" to a neutral role keeps the meaning.

### 7-state matrix (what the view can show today)

| State         | Where it occurs now                                                                                                 | Note for the plan                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| default       | data branch (`:100-174`): target reached, below target, `rate === null` ("—", no verdict `:37,136`), per-model rows | sink shows reached, below and partial (`recent` null) variants    |
| hover         | three links; `hover:underline` today                                                                                | static class on the sink, as `profile-states.astro:26`            |
| focus-visible | links have no own focus style today (browser default)                                                               | `buttonVariants` carries the `--ring` focus ring (`button.tsx:8`) |
| disabled      | no controls                                                                                                         | N/A — read-only page, no buttons or inputs                        |
| error         | `!stats` branch (`:82-91`)                                                                                          | `LoadError`                                                       |
| empty         | `!stats.hasData` (`:92-99`), CTA to `/generate`                                                                     | real empty state already; only tokens change                      |
| loading       | none                                                                                                                | N/A — SSR read, as on dashboard and profile                       |

Mobile: the table sits in `overflow-x-auto` with a 28rem minimum (`:104-105`), so at 375px it scrolls horizontally — existing behaviour, to be checked on the mobile screenshot, not a charge.

### Rendering the states in a kitchen sink

- Today the three branches and all helpers are in the page (`stats.astro:10-176`); a dev page cannot pass a `QualityStats` fixture into it.
- Precedent: `dashboard.astro` keeps only the SSR read and passes props to `DashboardView.astro` (`dashboard.astro:13-34`); `/dev/dashboard-states` renders `DashboardView` with fixed props (`dashboard-states.astro:1-25`).
- Fixtures: `buildQualityStats(counts)` is a pure function exported from `src/lib/ai/quality-stats.ts:102-121`, and `QualityStats` / `PeriodRates` / `QualityRate` are exported types (`:30-64`), so the sink can build reached / below / partial / empty stats from `OutcomeCount[]` without Supabase. `quality-stats.test.ts` already exercises it.
- Kitchen-sink 404 guard: `const enabled = import.meta.env.DEV; if (!enabled) Astro.response.status = 404;` (`profile-states.astro:15-18`).

### Guard and rule wiring (precedent)

- Append `src/pages/stats.astro`, the extracted view component and `src/pages/dev/stats-states.astro` to `FILES` (`check-ui-literals.mjs:7-35`) and update the header comment (`:1`, which lists the cleaned views).
- Add the same paths to the lint-staged guard glob (`package.json:67-75`), not a second key.
- `AGENTS.md:56`: add `/dev/stats-states` to the kitchen-sink sentence and `/stats` to the guard sentence; `AGENTS.md:59`: `LoadError` lists `/collection`, `/profile` — add `/stats`. Also the `LoadError.astro:4` comment. Keep edits above the managed-block marker (`AGENTS.md:66`).

## Code References

- `src/pages/stats.astro:10-23` - SSR read, `null` on no client or failure, structured log
- `src/pages/stats.astro:26-68` - formatting helpers, rows, periods
- `src/pages/stats.astro:72-81` - frame, glass card, gradient heading, back link
- `src/pages/stats.astro:82-99` - error and empty branches
- `src/pages/stats.astro:101-173` - table and two lists
- `src/components/LoadError.astro:1-23` - shared required-read error
- `src/components/ui/button.tsx:7-33` - `buttonVariants`
- `src/styles/global.css:43-118` - `.dark` values and `@theme inline`
- `src/lib/ai/quality-stats.ts:9,30-64,102-121` - target, types, `buildQualityStats`
- `src/pages/dashboard.astro:13-34`, `src/pages/dev/dashboard-states.astro:1-25` - page/view split and sink precedent
- `src/pages/profile.astro:31-43` - cleaned frame precedent
- `scripts/check-ui-literals.mjs:1-42` - guard `FILES` and regex
- `package.json:67-75` - lint-staged guard
- `AGENTS.md:50-59` - UI contract block

## Architecture Insights

- `/stats` is the last signed-in, non-auth view outside the guard: the seven archived `*-ui-contract` changes covered landing, dashboard, collection, add, generate, profile and review (`check-ui-literals.mjs:1`). `review-ui-contract` deferred it explicitly (`review-ui-contract/plan.md:71`).
- No new component is required. No new token is required either, unless decision 1 chooses a warning role against the repo precedent.
- The main structural work is the page/view split (as dashboard) so the sink can render fixtures; the metric stays in `quality-stats.ts`, and the formatting helpers move with the view.

## Historical Context (from prior changes)

- `context/archive/2026-12-06-dashboard-ui-contract/plan.md:30` - `stats` explicitly left on palette classes, only token values and the `dark` class changed globally. Supported: the palette classes are still there.
- `context/archive/2026-12-06-dashboard-ui-contract/plan.md:179,302` - the dashboard's error-tolerant SSR read follows the `stats.astro` pattern. Supported: `stats.astro:10-23` unchanged in shape.
- `context/archive/2026-12-12-review-ui-contract/plan.md:58,68` - a warning role was considered and rejected; notices use `text-muted-foreground` with an icon in `text-primary`. Applies to decision 1.
- `context/archive/2026-12-12-review-ui-contract/plan.md:71` - `/stats` left for its own change. This change.
- `context/archive/2026-11-14-acceptance-rate-stats/` - origin of the page; commit `789f60b` set the one-decimal target row and the verdict (`stats.astro:25-34`). These rules are behaviour and stay.

## Related Research

- `context/archive/2026-12-12-review-ui-contract/research.md`
- `context/archive/2026-12-12-profile-ui-contract/research.md`
- `context/archive/2026-12-06-dashboard-ui-contract/research.md`

## Open Questions (decisions for /10x-plan)

1. **"Poniżej celu" colour (C3).** Options: (a) `text-muted-foreground`, with the ✗ text carrying the meaning — matches the no-warning precedent; (b) `text-destructive` — strong, but "below target" is not an error; (c) add `--warning` in `:root`/`.dark` + `@theme inline` — reverses the review decision. Recommendation: (a); "osiągnięty" becomes `text-success`.
2. **Table component (C4, table part).** Keep a plain `<table>` on tokens (recommended: one table, no existing `ui/table`, dev pages use plain tables) or add `npx shadcn@latest add table`. If kept plain, record as deferred with that reason.
3. **View split for the sink (C5).** Extract `src/components/stats/StatsView.astro` taking `stats: QualityStats | null` (dashboard precedent) and keep only the SSR read in `stats.astro`.
4. **Empty-state CTA.** `buttonVariants({ variant: "link" })` inside the sentence or a separate button-styled link; both on tokens, layout choice.

Not checked:

- runtime behaviour: no build, dev server or browser run; answers come from source;
- `src/lib/services/stats.service.ts` and the `proposal_outcome_stats` RPC beyond the call site (not touched by a UI change).
