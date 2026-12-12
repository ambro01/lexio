# Landing UI contract Implementation Plan

## Overview

Put the anonymous landing page `/` under the UI contract that already covers dashboard, collection, add and generate. Replace the "10x Astro Starter" content with a Polish Lexio landing built only from tokens, role classes and `buttonVariants`, delete the dead `Topbar`, then add the kitchen sink, the literal guard and the AGENTS.md rule. This closes deferral D2 from `dashboard-ui-contract`.

## Current State Analysis

- `src/pages/index.astro:1-8` wraps `<Welcome />` in `Layout` (`lang="pl" class="dark"`, `Layout.astro:14`). Only anonymous visitors see it: `src/middleware.ts:19-20` redirects a signed-in user to `/dashboard`.
- `src/components/Welcome.astro` (114 lines) has:
  - **Decoration:** three palette orbs with arbitrary px sizes and blur (`:7-9`) and an inline `rgba()` star field (`:12-15`).
  - **Hero:** a gradient h1 "10x Astro Starter" and an English subtitle (`:22-27`).
  - **CTAs:** two hand-built links with no `focus-visible` styling (`:29-40`).
  - **Feature cards:** three copied glass cards describing the starter (`:45-112`).
  - **Literal count:** 20 offending lines / 40 matches under the guard's regex.
- `src/components/Topbar.astro` is imported only by `Welcome.astro:2`. Its signed-in branch (`:6-19`) cannot render on `/`. Its anonymous branch says "Not signed in" and duplicates the hero CTAs. It has 7 offending lines.
- The tokens are ready:
  - `.dark` role values `global.css:44-78`, published at `:80-118`;
  - `bg-cosmic` `:120-122`;
  - `buttonVariants` with a focus ring `src/components/ui/button.tsx:7-33`;
  - the card pattern `bg-card text-card-foreground border-border` `DashboardView.astro:29`.
- The guard is `scripts/check-ui-literals.mjs:7-28` (20 files). It runs in lint-staged (`package.json:74-76`) and CI (`.github/workflows/ci.yml:21`).
- The only error surface on `/` is the config `Banner`, rendered by `Layout.astro:22-35`. Its colours are hex literals in a scoped `<style>` (`Banner.astro:27-41`), and every page shares it.
- `scripts/smoke.mjs:39,65` checks only status codes for `/`: 200 for an anonymous visitor, 302 to `/dashboard` for a signed-in one.

## Desired End State

An anonymous visitor on `/` sees:

- a slim header with the "Lexio" wordmark and a ghost "Zaloguj się" link;
- a Polish hero explaining that Lexio turns English lesson materials into flashcards with Polish translations and spaced review;
- primary "Załóż konto" and outline "Zaloguj się" CTAs, both with a visible focus ring;
- three token cards: AI flashcards from PDF/text, spaced review, statistics;
- a soft glow in the primary colour over `bg-cosmic`.

In code:

- `Welcome.astro`, `index.astro` and `/dev/landing-states` have zero guard matches.
- `Topbar.astro` no longer exists.
- `npm run check:ui-literals` covers 23 files.
- `/dev/landing-states` shows the 7-state matrix in dev and returns 404 elsewhere.
- AGENTS.md lists the landing under the contract.

### Key Discoveries:

- `buttonVariants` in `.astro` is used as `class:list={cn(buttonVariants({ size: "lg" }), "w-full sm:w-auto")}` (`DashboardView.astro:27,53`).
- `--muted` was derived from these exact landing cards (`dashboard-ui-contract/tokens.md:22`). `bg-card`/`bg-muted` are translucent under `.dark` (`global.css:47,55`).
- The kitchen-sink guard is `const enabled = import.meta.env.DEV; if (!enabled) Astro.response.status = 404;`, with no frontmatter `return` (`dev/dashboard-states.astro:8-14`). Hover and focus are shown with static classes, `focusRing = "border-ring ring-ring/50 ring-3"` (`:27-34`).
- The guard regex misses px values inside an inline `style` and arbitrary values like `-[50%]` (dashboard impl-review F5). The decoration must use only scale utilities, so there is nothing for it to miss.
- `overflow-hidden` on the root (`Welcome.astro:5`) once clipped a focus ring elsewhere (collection F1). Check the CTA rings by eye.
- Kitchen sinks must not repeat element ids (add-word F2, generate F1). `Welcome` has no ids, and any added must be unique.

## What We're NOT Doing

- Tokenizing `Banner.astro`. It is shared by every page through `Layout`, so the landing kitchen sink shows it as-is as the error state. Recorded as a follow-up.
- Translating or tokenizing `/auth/signin`, `/auth/signup` and the other auth pages, which are English with palette classes (`signin.astro:8-24`). Recorded as a follow-up.
- Adding decoration tokens (`--glow-*`), a gradient-text utility or a star field. The glow uses existing role colours only.
- Adding a shadcn `Card` component. Precedent uses role classes directly.
- Changing the middleware redirect, `Layout`, or the smoke assertions.

## Implementation Approach

Rebuild `Welcome.astro` in place as a presentational, prop-less component on tokens, with `Topbar` folded into an inline header. Copy is drafted in Polish from `context/foundation/prd.md:21-30`, and the user reviews it at the phase 1 screenshot gate. Phase 2 then follows the four earlier contract changes exactly: kitchen sink, guard list, lint-staged glob, AGENTS.md.

## Phase 1: View on tokens

### Overview

Replace the starter landing with the Lexio landing using only tokens, role classes and `buttonVariants`, and delete `Topbar` (charges C1–C4).

### Changes Required:

#### 1. Remove Topbar

**File**: `src/components/Topbar.astro` (delete)

**Intent**: Its signed-in branch is unreachable on `/`, and its anonymous branch only duplicates the hero CTAs (C4).

**Contract**: The file is deleted and its import and usage at `Welcome.astro:2,18` are removed. No other importer exists.

#### 2. Landing view

**File**: `src/components/Welcome.astro`

**Intent**: Tell a visitor what Lexio does, in Polish, on contract (C1–C3).

**Contract**: Prop-less, as today. Structure, top to bottom:

- **Root:** `bg-cosmic text-foreground relative min-h-screen overflow-hidden`.
- **Decoration:** one or two `aria-hidden="true" pointer-events-none` orbs in role colours (`bg-primary/20`, `bg-primary/10`) with scale sizes and blur only (`size-72`, `size-64`, `blur-3xl`). No inline `style`, no `-[…]` values. The star field is removed.
- **Header:** `<header>` with the "Lexio" wordmark (`text-foreground font-bold`) and a "Zaloguj się" link to `/auth/signin` styled with `buttonVariants({ variant: "ghost", size: "sm" })`.
- **Hero (`<main>`):** an h1 in `text-foreground` with one accent word in `text-primary` (no gradient), a subtitle in `text-muted-foreground`, then two CTAs. "Załóż konto" goes to `/auth/signup` with `buttonVariants({ size: "lg" })`. "Zaloguj się" goes to `/auth/signin` with `buttonVariants({ variant: "outline", size: "lg" })`. On mobile they stack at `w-full`, and from `sm:` they sit side by side.
- **Cards:** three `<section>`/`<article>` cards with `bg-card text-card-foreground border-border rounded-2xl border p-6`. Each has an inline SVG icon (`text-primary`, `aria-hidden="true"`), an h2/h3 title in `text-foreground` and text in `text-muted-foreground`.
- **Draft copy** (from `prd.md:21-30`; the user edits it at the gate):
  - h1: "Zamień lekcję angielskiego w **fiszki**" (accent on "fiszki")
  - subtitle: "Wgraj PDF z lekcji albo wklej tekst — Lexio wybierze nowe słówka, przygotuje fiszki z polskim tłumaczeniem i przypomni o powtórce, zanim zapomnisz."
  - card 1: "Fiszki z PDF-a lub tekstu" — "AI wybiera słówka z materiałów z lekcji i proponuje tłumaczenie oraz przykład. Ty akceptujesz, poprawiasz albo odrzucasz."
  - card 2: "Powtórki we właściwym momencie" — "Codzienna kolejka powtórek oparta na sprawdzonej metodzie powtórek rozłożonych w czasie."
  - card 3: "Postępy pod kontrolą" — "Statystyki pokazują, ile słówek już znasz i które sprawiają Ci trudność."
- **Literals:** zero guard matches. No ids.

#### 3. Page title

**File**: `src/pages/index.astro`

**Intent**: Give the browser tab a descriptive Polish title in place of the bare default.

**Contract**: `<Layout title="Lexio — fiszki z lekcji angielskiego">`. Nothing else changes.

### Success Criteria:

#### Automated Verification:

- `src/components/Topbar.astro` does not exist and `grep -rn "Topbar" src` returns nothing
- The guard's regex finds 0 matches in `src/pages/index.astro` and `src/components/Welcome.astro` (temporary run with these two files added to `FILES`, or phase 2's list)
- `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass
- `npm run smoke` (when local Supabase runs) still passes "home renders" and "home redirects signed-in user"

#### Manual Verification:

- Screenshot of `/` anonymous at desktop and 375 px: Polish copy, header, hero, three cards, glow, no horizontal scroll
- Keyboard Tab through header link and both CTAs: focus ring fully visible (not clipped by `overflow-hidden`)
- User reviews and approves (or edits) the Polish copy

**Implementation Note**: After automated verification passes, pause for the screenshots and the copy review before phase 2.

---

## Phase 2: States, guard and rule

### Overview

Render the 7-state matrix on one page, put the landing under the guard in CI and pre-commit, and leave a rule for the next agent.

### Changes Required:

#### 1. Kitchen sink

**File**: `src/pages/dev/landing-states.astro` (new)

**Intent**: One page with every state of `/`, used as the visual gate.

**Contract**:

- **Guard and frame:** the same 404 guard and frame as `dev/dashboard-states.astro:8-14,56` (`Layout`, `bg-cosmic`, `{enabled && …}`). No Supabase.
- **(a) Matrix:** a Polish list "stan → gdzie pokazany / N/A z powodem":
  - default → (b);
  - hover and focus-visible → (d), static classes;
  - disabled → reference only, shown in (d) and N/A on the live page, because no control there is ever disabled;
  - error → (c);
  - empty and loading → N/A, because the page is static, with no data and no client fetch.
- **(b)** `<Welcome />` as is.
- **(c)** `<Banner variant="error">` with sample text like the one in `Layout`, placed directly above a second `<Welcome />`. This is the config-error view; Banner stays outside the contract (see "What We're NOT Doing").
- **(d) Controls:** the three landing controls (ghost sm, default lg, outline lg) in default, hover (static hover class), focus (`focusRing`) and disabled.
- **Literals:** zero guard matches. No duplicate ids.

#### 2. Guard and pre-commit

**File**: `scripts/check-ui-literals.mjs`, `package.json`

**Intent**: Make the contract fail a check for `/` as well, in CI and on commit.

**Contract**:

- `FILES` += `src/pages/index.astro`, `src/components/Welcome.astro`, `src/pages/dev/landing-states.astro`, for 23 files in total.
- The header comment reads "the cleaned views (landing, dashboard, collection, add and generate)".
- In lint-staged, extend the single brace glob at `package.json:74` so it matches every `FILES` entry. Keep one key; do not add a second entry.

#### 3. Agent rule

**File**: `AGENTS.md` ("UI contract" section, `:50-58`)

**Intent**: Tell the next agent that `/` is under the contract and where its kitchen sink is.

**Contract**:

- Kitchen-sink bullet (`:56`): add `/dev/landing-states`.
- `check:ui-literals` text: "landing, dashboard, collection, add and generate files".
- One line: decoration (glows, backgrounds) uses role colours and scale utilities only, never inline `style` or arbitrary values. The guard does not see inline styles.
- Write it above the 10x-cli managed block.

#### 4. Follow-ups

**File**: `context/changes/landing-ui-contract/change.md` (Notes)

**Intent**: Keep a record of the deferred work.

**Contract**: Append two bullets under Notes:

- tokenize `Banner.astro`, which is shared and uses hex literals;
- translate and tokenize the auth pages (`src/pages/auth/*.astro`).

### Success Criteria:

#### Automated Verification:

- `npm run check:ui-literals` passes and covers 23 files
- The guard fails on a temporary `text-blue-200` in `Welcome.astro` (check, then revert)
- Staging only `src/components/Welcome.astro` runs the guard in lint-staged (dry run shows the guard task once)
- `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass
- `/dev/landing-states` returns 404 in the production preview

#### Manual Verification:

- `/dev/landing-states` at desktop and 375 px: every cell of the matrix shown or marked N/A with a reason; Banner + landing render as the error view
- Final `/` screenshot unchanged compared with phase 1

**Implementation Note**: After automated verification passes, pause for manual confirmation of the screenshots, then run `/10x-impl-review`.

---

## Testing Strategy

### Unit Tests:

- None new. There is no logic change, and the existing `npm test` suite must keep passing.

### Integration Tests:

- `npm run smoke` covers `/`: 200 for an anonymous visitor, 302 to `/dashboard` for a signed-in one (`scripts/smoke.mjs:39,65`). No new assertions.

### Manual Testing Steps:

1. As an anonymous visitor, open `/`. Keyboard only, Tab through "Zaloguj się" (header), "Załóż konto" and "Zaloguj się" (hero), and press Enter on each to check its target.
2. While signed in, open `/` and confirm the redirect to `/dashboard` still happens.
3. At 375 px, confirm there is no horizontal scroll, the CTAs stack, and the cards are one column.
4. Take screenshots of `/dev/landing-states` at desktop and 375 px.

## Performance Considerations

Slightly lighter than today: one fewer component, the inline star-field gradients and one orb are gone, and there are no new dependencies.

## Migration Notes

Not applicable (no data).

## References

- Research: `context/changes/landing-ui-contract/research.md`
- D2 deferral: `context/archive/2026-12-06-dashboard-ui-contract/research.md:43`
- Previous contract change: `context/archive/2026-12-08-generate-ui-contract/plan.md`
- `.astro` buttons and card: `src/components/dashboard/DashboardView.astro:27-29,53`
- Kitchen-sink pattern: `src/pages/dev/dashboard-states.astro`
- Product copy source: `context/foundation/prd.md:21-30`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: View on tokens

#### Automated

- [x] 1.1 `src/components/Topbar.astro` does not exist and `grep -rn "Topbar" src` returns nothing — 1abda96
- [x] 1.2 The guard's regex finds 0 matches in `src/pages/index.astro` and `src/components/Welcome.astro` — 1abda96
- [x] 1.3 `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass — 1abda96
- [x] 1.4 `npm run smoke` (when local Supabase runs) still passes "home renders" and "home redirects signed-in user" — 1abda96

#### Manual

- [x] 1.5 Screenshot of `/` anonymous at desktop and 375 px: Polish copy, header, hero, three cards, glow, no horizontal scroll — 1abda96
- [x] 1.6 Keyboard Tab through header link and both CTAs: focus ring fully visible — 1abda96
- [x] 1.7 User reviews and approves (or edits) the Polish copy — 1abda96

### Phase 2: States, guard and rule

#### Automated

- [x] 2.1 `npm run check:ui-literals` passes and covers 23 files — 68f5f7d
- [x] 2.2 The guard fails on a temporary `text-blue-200` in `Welcome.astro` (check, then revert) — 68f5f7d
- [x] 2.3 Staging only `src/components/Welcome.astro` runs the guard in lint-staged — 68f5f7d
- [x] 2.4 `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass — 68f5f7d
- [x] 2.5 `/dev/landing-states` returns 404 in the production preview — 68f5f7d

#### Manual

- [x] 2.6 `/dev/landing-states` at desktop and 375 px: every cell of the matrix shown or marked N/A with a reason; Banner + landing render as the error view — 68f5f7d
- [x] 2.7 Final `/` screenshot unchanged compared with phase 1 — 68f5f7d
