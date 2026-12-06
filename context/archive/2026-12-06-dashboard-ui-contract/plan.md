# Dashboard UI Contract Implementation Plan

## Overview

Bring `src/pages/dashboard.astro` onto the repo's design-system contract: semantic tokens from `src/styles/global.css` and the shadcn `buttonVariants`. Make it the screen a signed-in user lands on, give it one piece of real data (the review queue size with a "Zacznij powtórkę" CTA), cover the 7-state matrix on a dev-only kitchen-sink page, and leave a guard (rule + failing check) so the next agent keeps using tokens. Charges C1–C5 come from `research.md`.

## Current State Analysis

- Tokens exist and are correctly split (`global.css:6-39` `:root`, `:41-73` `.dark`, `:75-111` `@theme inline`), but 0 pages read them; `.dark` is never active (no `dark` class anywhere in `src`). The dark "cosmic" look is palette classes plus the hex utility `bg-cosmic` (`global.css:113-115`). The base layer paints `body` with light `bg-background` (`global.css:121-123`).
- `dashboard.astro` has 13 hard-coded-scan hits (l.9-42), 0 token classes, 0 focus styles; six equal-weight links (l.19-38); a hand-built Sign out button (l.39-46); dev copy (l.18); mixed EN/PL.
- `buttonVariants` (`src/components/ui/button.tsx:7-37`) is a pure cva function — usable as a `class` on `<a>`/`<button>` in `.astro` without a React island.
- Sign-in redirects to `/` (`src/pages/api/auth/signin.ts:19`), which renders the starter hero (`index.astro`, `Welcome.astro:23-27`). Smoke asserts this (`scripts/smoke.mjs:63`). Anonymous `/dashboard` is already guarded (`middleware.ts:4,18-21`).
- `loadReviewQueue(client, { limit })` (`src/lib/services/review.service.ts:78-90`) returns the general session queue: non-mastered due cards, then new cards, at most `limit` (1–100).
- No Playwright; Husky runs `lint-staged` (`package.json:66-72`); CI runs lint/test/check/build/`check:client-only` (`.github/workflows/ci.yml:19-27`) and smoke against a preview.

## Desired End State

A signed-in user who signs in, or opens `/`, lands on `/dashboard`. The dashboard is Polish, built only from token classes and `buttonVariants`, shows "Do powtórki: N" (or "100+") with a primary "Zacznij powtórkę" button, a clear empty state when the queue is empty, and an inline error when the queue read fails. Keyboard focus is visible on every control. `/dev/dashboard-states` (dev only) shows every state side by side. `npm run check:ui-literals` fails on any palette class, hex/rgb/oklch or arbitrary px/rem value in the dashboard files, in CI and pre-commit, and `AGENTS.md` tells agents where tokens and components live.

Verify: hard-coded scan on dashboard files = 0; smoke green with new redirect assertions; kitchen-sink screenshots at desktop and 375 px.

### Key Discoveries:

- `global.css:4` already defines `@custom-variant dark (&:is(.dark *))`; putting `class="dark"` on `<html>` (`Layout.astro:14`) activates every `.dark` value and every `dark:` variant in `button.tsx`.
- The islands pass palette classes to `Button` via `className` (12 importers per research), so they mostly override token looks; variants they leave default (e.g. `default`, `outline`) will switch to dark values — regression check needed in Phase 1.
- `scripts/check-client-only.mjs` is the pattern for a small Node guard script with a clear exit code.

## What We're NOT Doing

- Restyling any other view (D1: `stats`, `collection`, `generate`, `add`, `profile`, `review`, `auth/*`, React islands) — they keep their palette classes; only token _values_ and the `dark` class change globally.
- Restyling the landing page `/` / `Welcome.astro` (D2) — anonymous visitors still see it unchanged.
- `Banner.astro` hex colours (D3).
- A light theme or a theme toggle.
- Extracting a shared page-shell/card component for all pages; adding Playwright or any new dependency.
- A pure "due only" count or a split due/new count — the number is the general session queue size (decision below).
- Showing per-tag queues on the dashboard.

## Implementation Approach

Follow the 10x-ui order: tokens → one view → states → guard. Phase 1 changes only the token layer (values + activation) so the view phase can use role classes immediately. Phase 2 rewrites the view and fixes the entry point in one go because the redirect makes the new view the landing screen. Phase 3 adds the single data read and splits presentation into `DashboardView.astro` so the kitchen sink can render every state from props without a database. Phase 4 locks it in.

## Critical Implementation Details

- **Token values in the repo, not in chat.** Record the chosen cosmic values (and where each came from: the current palette classes on the dashboard / `bg-cosmic` hex) in `context/changes/dashboard-ui-contract/tokens.md`, and put a one-line comment above the `.dark` block in `global.css` pointing to that file.
- **Focus on dark.** `--ring` in `.dark` (`global.css:59`, `oklch(0.556 0 0)`) is low-contrast against a near-black background; retune it together with `--primary` — moving the accent does not move the focus token.
- **Count semantics.** The number is the length of `loadReviewQueue(client, { limit: 100 })` (no tag) — exactly what "Zacznij powtórkę" will show. Length 100 → display "100+". Example: 0 overdue + 20 new cards → "20".

## Phase 1: Token layer

### Overview

Make the dark cosmic look live in tokens: retune `.dark`, activate it, add a `success` role, and make `bg-cosmic` read tokens.

### Changes Required:

#### 1. Dark token values

**File**: `src/styles/global.css`, `context/changes/dashboard-ui-contract/tokens.md` (new)

**Intent**: Retune the `.dark` block so background, card, foreground, muted-foreground, primary (purple accent), border, input and ring reproduce today's cosmic look (C1); record the raw values and their origin in `tokens.md`.

**Contract**: Token names unchanged; only `.dark` values change. `:root` (light) stays as shipped. Card may be translucent (e.g. white at ~8–10% alpha) to keep the glass look. `--ring` must be clearly visible on `--background` and `--card`.

#### 2. Success role

**File**: `src/styles/global.css`

**Intent**: Add a semantic success colour for confirmation messages (C1, dashboard l.14).

**Contract**: `--success` and `--success-foreground` in both `:root` and `.dark`, published as `--color-success` / `--color-success-foreground` in `@theme inline` (so `text-success` exists). No raw colours inside `@theme inline`.

#### 3. Cosmic background from tokens

**File**: `src/styles/global.css`

**Intent**: `bg-cosmic` keeps its gradient but reads token variables instead of hex, so other pages that use it follow the token values.

**Contract**: `@utility bg-cosmic` contains no hex/rgb literal; it references `var(--background)` (and, if a second stop is needed, a token such as `--card` or a `color-mix` of tokens).

#### 4. Activate dark mode

**File**: `src/layouts/Layout.astro`

**Intent**: Put `class="dark"` on `<html>` so `.dark` values and `dark:` variants apply app-wide; `body` (`bg-background`) becomes dark instead of white.

**Contract**: `<html class="dark" …>`; no other layout change in this phase.

### Success Criteria:

#### Automated Verification:

- Lint passes: `npm run lint`
- Type/template check passes: `npx astro check`
- Build passes: `npm run build`
- `@utility bg-cosmic` and `@theme inline` contain no hex/rgb literal: `grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(' src/styles/global.css` returns no line inside those blocks
- `tokens.md` exists in the change folder and lists every retuned `.dark` value

#### Manual Verification:

- Dashboard, `/`, `/auth/signin`, `/generate`, `/review`, `/collection`, `/add`, `/profile`, `/stats` still render dark and readable (no white body flash, no unreadable default-variant Button in an island)
- Keyboard focus ring visible on a Button in one island (e.g. `/review`) against the dark background

**Implementation Note**: After automated checks pass, pause for manual confirmation before Phase 2.

---

## Phase 2: Dashboard view and entry point

### Overview

Rebuild the dashboard markup from tokens and `buttonVariants` with a clear action hierarchy and Polish copy, and make it the post-sign-in landing screen (C1–C5).

### Changes Required:

#### 1. Dashboard markup

**File**: `src/pages/dashboard.astro`

**Intent**: Replace every palette class with role classes (`bg-background`/`bg-cosmic`, `bg-card text-card-foreground border-border`, `text-foreground`, `text-muted-foreground`, `text-success`); render actions with `buttonVariants` — primary for the main actions (Powtórka, Nowa lekcja), outline/ghost for secondary (Dodaj słowo, Kolekcja, Statystyki, Profil), and `Wyloguj` as a `buttonVariants` button in the sign-out form. Remove the dev sentence (l.18) and translate the English strings (heading, welcome, password-updated message, Sign out).

**Contract**: No palette class, hex/rgb/oklch or arbitrary `-[Npx]` value in the file. Every link/button gets focus-visible from `buttonVariants` (`focus-visible:ring-ring`). Sign-out stays a native `POST /api/auth/signout` form. Layout readable at 375 px (actions wrap/stack, tap targets ≥ `size: "default"` height).

#### 2. Page language and title

**File**: `src/layouts/Layout.astro`

**Intent**: Match the Polish UI (C5).

**Contract**: `<html lang="pl" class="dark">`; default title becomes "Lexio" instead of "10x Astro Starter" (pages that pass `title` are unaffected).

#### 3. Post-sign-in landing

**File**: `src/pages/api/auth/signin.ts`, `src/pages/index.astro`

**Intent**: Signed-in users land on their dashboard, from sign-in and from `/` (C4).

**Contract**: Successful sign-in redirects to `/dashboard`. `index.astro` redirects to `/dashboard` when `Astro.locals.user` is set; anonymous visitors still get `Welcome`. Sign-out keeps redirecting to `/`.

#### 4. Smoke assertions

**File**: `scripts/smoke.mjs`

**Intent**: Keep smoke aligned with the new entry point.

**Contract**: l.63 expects `location: "/dashboard"`; add "home redirects signed-in user" (`GET /` → 302 `/dashboard`) after sign-in; "home renders" (anonymous, l.39) stays 200.

### Success Criteria:

#### Automated Verification:

- Hard-coded scan on `src/pages/dashboard.astro` returns 0 lines (skill regex from `/10x-ui`)
- Lint passes: `npm run lint`
- Type/template check passes: `npx astro check`
- Build passes: `npm run build`
- Smoke passes against a local preview with the new redirect assertions: `npm run smoke`

#### Manual Verification:

- Signing in lands on `/dashboard`; opening `/` while signed in lands on `/dashboard`; signed out, `/` shows the landing
- Tab through the dashboard: every action and Wyloguj shows a visible focus ring; hover changes are visible
- Screenshot at desktop and 375 px: primary actions stand out from secondary ones, nothing overflows

**Implementation Note**: After automated checks pass, pause for manual confirmation before Phase 3.

---

## Phase 3: Data and states

### Overview

Add the review-queue count with the "Zacznij powtórkę" CTA, real empty and error states, a presentational `DashboardView.astro`, and a dev-only kitchen sink showing the 7-state matrix.

### Changes Required:

#### 1. Queue count

**File**: `src/pages/dashboard.astro`, `src/lib/dashboard.ts` (new), `src/lib/dashboard.test.ts` (new)

**Intent**: Read the general review queue server-side and turn it into a display value; a failed read becomes the error state instead of breaking the page (follows the `stats.astro`/`review.astro` pattern: structured `console.log` line, page still renders).

**Contract**: `loadReviewQueue(client, { limit: 100 })` without a tag. Pure helper `queueSummary(length: number, cap = 100)` → `{ count: number; label: string; empty: boolean }` where `label` is `"100+"` when `length >= cap`, else the number. Unit tests: 0 → empty, 20 → "20", 100 → "100+". No client or thrown error → `{ status: "error" }` passed to the view; log event `dashboard_queue_failed` with the error message only.

#### 2. Presentational view

**File**: `src/components/dashboard/DashboardView.astro` (new), `src/pages/dashboard.astro`

**Intent**: Move all dashboard markup into a component driven by props so the kitchen sink can render every state without Supabase.

**Contract**: Props `{ email: string; passwordUpdated: boolean; queue: { status: "ok"; count: number; label: string; empty: boolean } | { status: "error" } }`. States: **default** (label + primary "Zacznij powtórkę" → `/review`), **empty** (message "Nic do powtórki" + primary "Nowa lekcja" and secondary "Dodaj słowo", no review CTA), **error** ("Nie udało się wczytać kolejki powtórek" next to the queue block, `text-destructive` plus text, review link still available). The page only loads data and renders `<DashboardView …/>`.

#### 3. Kitchen sink

**File**: `src/pages/dev/dashboard-states.astro` (new)

**Intent**: One page showing the dashboard in every state for review and screenshots (visual gate).

**Contract**: Returns 404 when `!import.meta.env.DEV`. Renders `DashboardView` for default, empty, error and password-updated, plus a row of the dashboard's controls in forced states: hover (described/static class), focus-visible (`data-` or autofocus demo), disabled (shown on a `buttonVariants` button with `disabled` to document the token look). Each cell labelled. Matrix outcome documented on the page and in `plan.md` Progress notes:

- default, hover, focus-visible, error, empty → shown
- disabled → shown as a reference only; N/A on the live dashboard (no control is ever disabled: the empty state replaces the CTA instead of disabling it)
- loading → N/A: the count is read during SSR, there is no client fetch, so no layout shift on arrival

### Success Criteria:

#### Automated Verification:

- Unit tests pass: `npm test` (includes `queueSummary` cases 0 / 20 / 100)
- Hard-coded scan on `src/pages/dashboard.astro`, `src/components/dashboard/DashboardView.astro` and `src/pages/dev/dashboard-states.astro` returns 0 lines
- Lint, check and build pass: `npm run lint`, `npx astro check`, `npm run build`
- Smoke passes: `npm run smoke`
- In a production build, `/dev/dashboard-states` returns 404 (preview request)

#### Manual Verification:

- Kitchen-sink screenshots at desktop and 375 px show all 7 cells (shown or N/A with reason)
- With a user who has cards in the queue, the dashboard shows the count; with an empty queue, the empty state; the number matches what `/review` starts with
- Error text is next to the queue block and readable; not colour-only

**Implementation Note**: After automated checks pass, pause for manual confirmation before Phase 4.

---

## Phase 4: Guard

### Overview

Leave a rule and a failing check so the next agent keeps the dashboard on tokens and components.

### Changes Required:

#### 1. Hard-coded value check

**File**: `scripts/check-ui-literals.mjs` (new), `package.json`

**Intent**: Fail when a palette class, colour function, hex or arbitrary px/rem value appears in the cleaned dashboard files.

**Contract**: Scans a fixed list (`src/pages/dashboard.astro`, `src/components/dashboard/DashboardView.astro`, `src/pages/dev/dashboard-states.astro`) with the `/10x-ui` regex; prints `file:line: match` and exits 1 on any hit, 0 otherwise; ignores CLI args (lint-staged passes filenames). `npm run check:ui-literals`. Follows `scripts/check-client-only.mjs` style (header comment, plain Node, no deps).

#### 2. Wire into CI and pre-commit

**File**: `.github/workflows/ci.yml`, `package.json` (`lint-staged`)

**Intent**: Run the check where it cannot be forgotten.

**Contract**: CI `ci` job runs `npm run check:ui-literals` after `npm run lint`. `lint-staged` runs `node scripts/check-ui-literals.mjs` for `src/pages/dashboard.astro`, `src/components/dashboard/**`, `src/pages/dev/**`.

#### 3. Agent rule

**File**: `AGENTS.md`

**Intent**: Tell the next agent where tokens and components live and what is forbidden.

**Contract**: A short "UI contract" block outside any `<!-- BEGIN @przeprogramowani/10x-cli -->` … `<!-- END … -->` block: tokens in `src/styles/global.css` (`:root`/`.dark` values, `@theme inline` publishes; app runs with `class="dark"`); components in `src/components/ui` — check there first, add with `npx shadcn@latest add <name>`, in `.astro` use `buttonVariants`; no palette classes, colour literals or arbitrary values in views — use role classes (`bg-card`, `text-muted-foreground`, `text-primary`, `text-success`, `text-destructive`); kitchen sink at `/dev/dashboard-states`; `npm run check:ui-literals` enforces it on the dashboard.

### Success Criteria:

#### Automated Verification:

- `npm run check:ui-literals` exits 0 on the cleaned files
- Adding `text-blue-300` to `DashboardView.astro` makes `npm run check:ui-literals` exit 1 with `file:line` (then revert)
- Lint passes: `npm run lint`
- CI workflow contains the `check:ui-literals` step: `grep -n "check:ui-literals" .github/workflows/ci.yml`

#### Manual Verification:

- `AGENTS.md` UI block reads clearly and sits outside the CLI-managed block
- A staged edit to `DashboardView.astro` with a palette class is rejected by the pre-commit hook

---

## Testing Strategy

### Unit Tests:

- `queueSummary`: 0 → empty, 20 → "20", 99 → "99", 100 → "100+".

### Integration Tests:

- Smoke: sign-in → 302 `/dashboard`; signed-in `GET /` → 302 `/dashboard`; signed-in `/dashboard` → 200; anonymous `/` → 200.

### Manual Testing Steps:

1. Sign in → lands on dashboard; count matches the first session on `/review`.
2. Tab through all controls; focus ring visible on each.
3. Open `/dev/dashboard-states` in dev; screenshot desktop + 375 px.
4. Click through the other views to confirm the dark token switch broke nothing.

## Performance Considerations

One extra RPC (`review_queue`, limit 100) per dashboard render — same call `/review` makes when a session starts; acceptable for a single-user MVP.

## Migration Notes

None (no data changes). Commit tooling files (`.claude/`, `CLAUDE.md`) separately from phase commits (`context/foundation/lessons.md`).

## References

- Research and charges: `context/changes/dashboard-ui-contract/research.md`
- Token source: `src/styles/global.css:4-124`
- Button: `src/components/ui/button.tsx:7-37`
- Queue: `src/lib/services/review.service.ts:74-90`
- Error-tolerant page pattern: `src/pages/stats.astro:10-22`, `src/pages/review.astro:9-23`
- Guard script pattern: `scripts/check-client-only.mjs`
- UI checklist: `.claude/skills/10x-ui/references/ui-quality-checklist.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Token layer

#### Automated

- [x] 1.1 Lint passes: `npm run lint` — 765cc90
- [x] 1.2 Type/template check passes: `npx astro check` — 765cc90
- [x] 1.3 Build passes: `npm run build` — 765cc90
- [x] 1.4 `@utility bg-cosmic` and `@theme inline` contain no hex/rgb literal — 765cc90
- [x] 1.5 `tokens.md` exists in the change folder and lists every retuned `.dark` value — 765cc90

#### Manual

- [x] 1.6 All app views still render dark and readable after the token switch — 765cc90
- [x] 1.7 Keyboard focus ring visible on an island Button against the dark background — 765cc90

### Phase 2: Dashboard view and entry point

#### Automated

- [x] 2.1 Hard-coded scan on `src/pages/dashboard.astro` returns 0 lines — 1cc6bad
- [x] 2.2 Lint passes: `npm run lint` — 1cc6bad
- [x] 2.3 Type/template check passes: `npx astro check` — 1cc6bad
- [x] 2.4 Build passes: `npm run build` — 1cc6bad
- [x] 2.5 Smoke passes with the new redirect assertions: `npm run smoke` — 1cc6bad

#### Manual

- [x] 2.6 Sign-in and signed-in `/` land on `/dashboard`; signed-out `/` shows the landing — 1cc6bad
- [x] 2.7 Focus ring and hover visible on every dashboard control — 1cc6bad
- [x] 2.8 Desktop and 375 px screenshots show clear hierarchy without overflow — 1cc6bad

> Note (Phase 2, from impl review): the signed-in `/` → `/dashboard` redirect is implemented in `src/middleware.ts` (exact `pathname === "/"` match, before the protected-route check), not in `src/pages/index.astro`, which is unchanged.

### Phase 3: Data and states

#### Automated

- [x] 3.1 Unit tests pass: `npm test` (queueSummary 0 / 20 / 100) — 9256849
- [x] 3.2 Hard-coded scan on dashboard, DashboardView and kitchen sink returns 0 lines — 9256849
- [x] 3.3 Lint, check and build pass — 9256849
- [x] 3.4 Smoke passes: `npm run smoke` — 9256849
- [x] 3.5 `/dev/dashboard-states` returns 404 in a production build — 9256849

#### Manual

- [x] 3.6 Kitchen-sink screenshots at desktop and 375 px show all 7 cells — 9256849
- [x] 3.7 Dashboard count, empty state and `/review` session agree for a real user — 9256849
- [x] 3.8 Error text sits next to the queue block and is not colour-only — 9256849

> State matrix (Phase 3): default, hover, focus-visible, error, empty → shown on `/dev/dashboard-states`; disabled → reference only, N/A on the live dashboard (the empty state replaces the CTA instead of disabling it); loading → N/A (count read during SSR, no client fetch).

### Phase 4: Guard

#### Automated

- [x] 4.1 `npm run check:ui-literals` exits 0 on the cleaned files — c90ff3d
- [x] 4.2 A planted palette class makes `check:ui-literals` exit 1 with file:line — c90ff3d
- [x] 4.3 Lint passes: `npm run lint` — c90ff3d
- [x] 4.4 CI workflow contains the `check:ui-literals` step — c90ff3d

#### Manual

- [x] 4.5 AGENTS.md UI block is clear and outside the CLI-managed block — c90ff3d
- [x] 4.6 Pre-commit hook rejects a staged palette class in DashboardView — c90ff3d
