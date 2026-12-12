# Stats UI contract Implementation Plan

## Overview

This plan moves `/stats` (`src/pages/stats.astro`) onto the existing design-system contract:

- role tokens from `src/styles/global.css`;
- the shared `LoadError` component and `buttonVariants`.

It then gives `/stats` the same coverage as the seven views already cleaned: a dev-only states page, the literal guard and lint-staged entry, and the AGENTS.md rule. It is the last signed-in, non-auth view outside the guard.

## Current State Analysis

See `research.md`. In short:

- **Hard-coded values:** the guard's regex finds 28 matches on 22 lines in `stats.astro`. The page uses 0 role-token classes and imports nothing from `ui/` or the shared components.
- **Page frame (C1):** glass card `bg-white/10`, gradient `<h1>`, palette back link (`stats.astro:73,75,78`). The cleaned sibling `/profile` uses `bg-card` + `text-foreground` + a ghost `buttonVariants` link (`profile.astro:32-35`).
- **Table and text (C2):** helper text `text-blue-100/xx` on 9 lines, values `text-white` (`:159,169,170`), rules `border-white/10|5` (`:107,120`), arbitrary `min-w-[28rem]` (`:105`).
- **Verdict (C3):** `text-green-300` / `text-amber-300` (`:138`). `--success` exists (`global.css:60`). There is no warning role, and `review-ui-contract` rejected adding one.
- **Error block (C4):** `:83-91` hand-copies `LoadError.astro` on palette reds.
- **No coverage (C5):** no entry in the guard's `FILES` (`scripts/check-ui-literals.mjs:7-38`, 30 files today), the lint-staged glob (`package.json:73`) or `AGENTS.md:56`. There is no `/dev/stats-states`. All view logic is inline in the page frontmatter (`stats.astro:10-68`), so a sink cannot render fixtures.

## Desired End State

**On a normal load, `/stats` looks like the sibling cleaned pages:**

- a `bg-card text-card-foreground border-border` card on the unchanged `bg-cosmic` frame;
- a `text-foreground` `<h1>`;
- a ghost back link to `/dashboard`;
- the quality table and the two lists on `text-foreground` (headings, values) and `text-muted-foreground` (labels, helper text);
- table rules on `border-border` (header) and `border-border/50` (rows), with a `min-w-md` minimum width;
- the verdict "✓ osiągnięty" in `text-success`, while "✗ poniżej celu" stays in `text-muted-foreground` and relies on its text.

**Empty data:** the muted sentence "Brak danych." followed by a default-variant `buttonVariants` link "Wygeneruj pierwszą lekcję" to `/generate`.

**Failed read or no client:** the unchanged `stats_page_failed` log line, then `LoadError` with "Nie udało się wczytać statystyk." and a reload link to `/stats`.

**`/dev/stats-states` (dev only, 404 elsewhere)** shows every cell of the 7-state matrix. The guard covers 33 files. AGENTS.md names the new sink and `/stats`.

How to check it:

- `npm run check:ui-literals` passes over 33 files;
- the screenshots in the manual steps.

### Key Discoveries:

- Dashboard precedent for the split: the page keeps only the SSR read and passes props to a view component (`dashboard.astro:13-34`, `DashboardView.astro`). The sink renders the view with fixed props (`dashboard-states.astro`).
- Fixtures need no Supabase: `buildQualityStats(counts: OutcomeCount[])` is pure and exported (`src/lib/ai/quality-stats.ts:102-121`), and so are the types (`:30-64`).
- `min-w-md` is the Tailwind v4 container-scale equivalent of `min-w-[28rem]` (`--container-md` = 28rem; `tailwindcss ^4.2.4`).
- Kitchen-sink 404 guard: `const enabled = import.meta.env.DEV; if (!enabled) Astro.response.status = 404;`, with no frontmatter `return` (`dashboard-states.astro:7-13`).
- Static hover/focus classes in sinks reproduce `buttonVariants` states: focus ring `border-ring ring-ring/50 ring-3`, ghost hover `bg-accent/50`, default hover `bg-primary/90` (`dashboard-states.astro:27-34`).
- The verdict is judged on the shown one-decimal value (`stats.astro:31-34`, commit `789f60b`). That rule is behaviour and moves unchanged.

## What We're NOT Doing

- No new tokens or palette, no `shadcn init`, and no `--warning` role. "Poniżej celu" uses `text-muted-foreground`, matching the review-ui-contract decision.
- No `ui/table` (`npx shadcn@latest add table`). The single table stays plain `<table>` on tokens. Deferred: revisit if a second data table appears in a signed-in view.
- No change to `getQualityStats`, `stats.service.ts`, the `proposal_outcome_stats` RPC, `quality-stats.ts` or the metric rules (target, one-decimal verdict, per-model order).
- No change to the `bg-cosmic` frame utility or to middleware protection of `/stats`.
- No unit or E2E tests; test strategy belongs to Module 3.

## Implementation Approach

The two phases follow profile-ui-contract and review-ui-contract:

1. Make the live view correct: page/view split, tokens, shared components.
2. Add the states page and wire the guard and rule, so the contract stays enforced.

Phase 1 already makes both files pass the guard's regex. Phase 2 only adds the sink and registers the files.

## Phase 1: View on tokens and shared error

### Overview

Split `/stats` into an SSR read and a view component, then move every literal in the view to a role class, `LoadError` or `buttonVariants`.

### Changes Required:

#### 1. Stats view component

**File**: `src/components/stats/StatsView.astro` (new)

**Intent**: Takes the whole card and its three branches (error, empty, data) out of the page, so the sink can render them with fixtures. The formatting helpers (`percent`, `reachesTarget`, `rateText`, `shareText`), `StatsRow`, `rows` and `periods` move here unchanged in behaviour.

**Contract**: `interface Props { stats: QualityStats | null }`. It renders the card element (`mx-auto my-8 w-full max-w-3xl rounded-2xl border p-4 sm:p-8` + `bg-card text-card-foreground border-border`) with the header and branches. It does not render the `bg-cosmic` frame or `Layout`. Token mapping:

- `<h1>`: `text-foreground`, no gradient.
- Back link: `buttonVariants({ variant: "ghost", size: "sm" })`, text "← Dashboard".
- `!stats`: `<LoadError message="Nie udało się wczytać statystyk." href="/stats" />`.
- `!stats.hasData`: `<p class="text-muted-foreground text-sm">Brak danych.</p>` followed by `<a href="/generate">` styled `buttonVariants()` (default variant), text "Wygeneruj pierwszą lekcję".
- Section `<h2>`s: `text-foreground`. `thead`, nested row labels, target hint and list labels: `text-muted-foreground`. Values: `text-foreground`.
- Table: `min-w-md`; header row `border-border`, body rows `border-border/50`.
- Verdict: `reached ? "text-success" : "text-muted-foreground"`. The ✓/✗ text stays.

#### 2. Stats page

**File**: `src/pages/stats.astro`

**Intent**: Keeps only the SSR read (client, `getQualityStats`, `stats_page_failed` log, `null` on no client or failure) and renders `<StatsView stats={stats} />` inside `Layout` and the `bg-cosmic min-h-screen p-4` frame.

**Contract**: The frontmatter `stats: QualityStats | null` logic (`:10-23`) is unchanged. The top comment points to `StatsView` for the branches.

### Success Criteria:

#### Automated Verification:

- The guard's regex finds 0 matches in `src/pages/stats.astro` and `src/components/stats/StatsView.astro`
- `stats.astro` contains no markup beyond `Layout`, the frame `div` and `StatsView`; the helpers live only in `StatsView.astro`
- `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass

#### Manual Verification:

- A screenshot of `/stats` with data, at desktop and 375 px, matches the sibling frame (`/profile`); at 375 px only the table scrolls horizontally, the page does not
- Keyboard Tab reaches the back link with a fully visible focus ring
- The figures and verdicts on the live page match the pre-change page for the same account (same numbers, same ✓/✗)
- A forced read failure shows `LoadError` with the reload link and logs one `stats_page_failed` line

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: States, guard and rule

### Overview

Add `/dev/stats-states`, register the three files with the guard and lint-staged, and record `/stats` in the AGENTS.md rule.

### Changes Required:

#### 1. Kitchen sink

**File**: `src/pages/dev/stats-states.astro` (new)

**Intent**: Renders `StatsView` once per state from `buildQualityStats` fixtures, plus a labelled 7-state matrix and a controls table with static hover/focus classes, following `dashboard-states.astro`.

**Contract**: Uses the dev-only 404 guard (`enabled = import.meta.env.DEV`). Labelled views:

- "Cel osiągnięty": lesson rate ≥ 75% in both periods, two models, one of them `null` ("nieznany model").
- "Poniżej celu": lesson rate < 75% in both periods.
- "Na granicy": exactly 3 accepted / 1 wrong (75,0%), reached.
- "Częściowe dane": no recent outcomes, so the "Ostatnie 30 dni" column shows "—" with no verdict.
- "Pusty": `buildQualityStats([])`.
- "Błąd odczytu": `stats={null}`.

Matrix rows: default, hover, focus-visible (shown, static classes on the ghost back link, the default CTA and the `LoadError` link variant); error and empty (shown, labelled views). disabled is N/A, since the read-only page has no controls. loading is N/A, since the read happens in SSR.

#### 2. Guard

**File**: `scripts/check-ui-literals.mjs`

**Intent**: Brings `/stats` under the guard.

**Contract**: Append `src/pages/stats.astro`, `src/components/stats/StatsView.astro` and `src/pages/dev/stats-states.astro` to `FILES` (33 in total). Add "stats" to the cleaned-views list in the header comment.

#### 3. lint-staged

**File**: `package.json`

**Intent**: Runs the guard when stats files are staged.

**Contract**: Extend the existing guard glob key with `src/pages/stats.astro,src/components/stats/**,src/pages/dev/stats-states.astro`. Do not add a second key.

#### 4. Rule

**Files**: `AGENTS.md`, `src/components/LoadError.astro`

**Intent**: Records the new coverage where the next agent reads it.

**Contract**:

- In `AGENTS.md:56`, add `/dev/stats-states` to the kitchen-sink list and "stats" to the guard sentence.
- In `AGENTS.md:59`, extend the `LoadError` users `(/collection, /profile)` with `/stats`.
- In the `LoadError.astro:4` comment, add `/stats`.
- Keep all edits above the managed-block marker.

### Success Criteria:

#### Automated Verification:

- `npm run check:ui-literals` passes and covers 33 files
- The guard fails on a temporary `text-amber-300` in `StatsView.astro` (check, then revert)
- Staging only `StatsView.astro` runs the guard once in lint-staged
- `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass
- `/dev/stats-states` returns 404 in the production preview

#### Manual Verification:

- At desktop and 375 px, `/dev/stats-states` shows every matrix cell or N/A with a reason, and each labelled view looks as specified
- Final `/stats` screenshot unchanged compared with phase 1

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding.

---

## Testing Strategy

### Unit Tests:

- None added (Module 3). The existing `quality-stats.test.ts` still covers `buildQualityStats`, which the sink fixtures rely on.

### Integration Tests:

- None. The guard (`check:ui-literals`) is the enforcement mechanism.

### Manual Testing Steps:

1. Sign in with an account that has outcomes and open `/stats` at desktop and 375 px. Compare it with `/profile` and with the numbers before the change.
2. Tab through the page and check the focus ring on the back link.
3. Force a read failure, for example by stopping local Supabase. Expect `LoadError` and one `stats_page_failed` log line.
4. Open `/dev/stats-states` and check each labelled view and each matrix row.

## Performance Considerations

None. The page still performs one SSR read, and the view split adds no client JavaScript.

## Migration Notes

None. There is no data or API change.

## References

- Related research: `context/changes/stats-ui-contract/research.md`
- Page/view split precedent: `src/pages/dashboard.astro:13-34`, `src/components/dashboard/DashboardView.astro`
- Sink precedent: `src/pages/dev/dashboard-states.astro`, `src/pages/dev/profile-states.astro`
- Prior plans: `context/archive/2026-12-12-profile-ui-contract/plan.md`, `context/archive/2026-12-12-review-ui-contract/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: View on tokens and shared error

#### Automated

- [x] 1.1 The guard's regex finds 0 matches in `src/pages/stats.astro` and `src/components/stats/StatsView.astro` — bd2e77d
- [x] 1.2 `stats.astro` contains no markup beyond `Layout`, the frame `div` and `StatsView`; the helpers live only in `StatsView.astro` — bd2e77d
- [x] 1.3 `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass — bd2e77d

#### Manual

- [x] 1.4 A screenshot of `/stats` with data, at desktop and 375 px, matches the sibling frame (`/profile`); at 375 px only the table scrolls horizontally, the page does not — bd2e77d
- [x] 1.5 Keyboard Tab reaches the back link with a fully visible focus ring — bd2e77d
- [x] 1.6 The figures and verdicts on the live page match the pre-change page for the same account (same numbers, same ✓/✗) — bd2e77d
- [x] 1.7 A forced read failure shows `LoadError` with the reload link and logs one `stats_page_failed` line — bd2e77d

### Phase 2: States, guard and rule

#### Automated

- [x] 2.1 `npm run check:ui-literals` passes and covers 33 files — 4a0d60a
- [x] 2.2 The guard fails on a temporary `text-amber-300` in `StatsView.astro` (check, then revert) — 4a0d60a
- [x] 2.3 Staging only `StatsView.astro` runs the guard once in lint-staged — 4a0d60a
- [x] 2.4 `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass — 4a0d60a
- [x] 2.5 `/dev/stats-states` returns 404 in the production preview — 4a0d60a

#### Manual

- [x] 2.6 At desktop and 375 px, `/dev/stats-states` shows every matrix cell or N/A with a reason, and each labelled view looks as specified — 4a0d60a
- [x] 2.7 Final `/stats` screenshot unchanged compared with phase 1 — 4a0d60a
