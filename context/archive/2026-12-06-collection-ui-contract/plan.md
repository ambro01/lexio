# Collection UI Contract Implementation Plan

## Overview

Move `/collection` (`src/pages/collection.astro` plus the island `src/components/collection/*`) onto the contract that `dashboard-ui-contract` set up: semantic tokens from `src/styles/global.css` and components from `src/components/ui`. The island's shared helpers (`shared.tsx`) are tokenised once, and `/review` picks them up (checked with a regression screenshot). The change ends with a dev kitchen sink covering 7 states, the `check:ui-literals` guard extended to the collection files, and a rule in `AGENTS.md`. Charges C1–C5 come from `research.md`.

## Current State Analysis

- Tokens are active: `class="dark"` on `<html>` (`Layout.astro:14`), cosmic values in `.dark` (`global.css:44-75`) including `--success`, `--destructive`, `--input`, `--ring`, `--popover`. There is no `--warning`. `bg-cosmic` is a gradient built from tokens (`global.css:120-122`).
- `src/components/ui/` contains only `button.tsx` (`Button`, `buttonVariants`, focus-visible ring l.8) and `LibBadge.astro`. shadcn is configured (`components.json`: new-york, lucide, aliases `@/components/ui`).
- The 5 view files have 50 hard-coded-scan hits and 0 token classes (research "View → source").
- `shared.tsx:11-14` defines `inputClass` (`focus:outline-none`), `optionClass`, `actionClass`; `:86-88` `Spinner`; `:90-121` `ErrorBox`. `actionClass` overrides 9 `Button`s (C2), and `inputClass` takes focus away from 6 kinds of fields (C3).
- `ReviewSession.tsx:4` imports `ErrorBox, Spinner, actionClass, inputClass, optionClass` from `@/components/collection/shared` and uses them at l.42, 198, 226, 229, 234, 262, 268, 272, 387, 425, 431, 438.
- Guard `scripts/check-ui-literals.mjs:7-11` scans 3 dashboard files. `lint-staged` (`package.json:67-70`) and CI already run it.
- The dashboard kitchen-sink pattern: `src/pages/dev/dashboard-states.astro` returns 404 outside `import.meta.env.DEV` (l.11-14), has fixed props, a 7-state matrix list (l.36-51) and static classes for hover/focus (`focusRing`, l.27-34).

## Desired End State

`/collection` looks like the dashboard: a card from `bg-card`/`border-border`, text `text-foreground`/`text-muted-foreground`, buttons from `Button`/`buttonVariants` without class overrides, fields from shadcn `Input`/`Textarea` with a visible focus ring, CEFR/"Opanowane" badges from `Badge`, errors in `destructive`, and the empty state with two clear CTAs. `/review` uses the same tokenised helpers without any change to `ReviewSession.tsx`. `/dev/collection-states` (dev only) shows all 7 states. `npm run check:ui-literals` covers the collection files and passes. `AGENTS.md` describes the collection's place in the contract.

Verify: hard-coded scan on the 5 view files plus the kitchen sink = 0; lint, `astro check` and build pass; screenshots at desktop and 375 px of `/collection`, `/dev/collection-states` and `/review` (regression).

### Key Discoveries:

- `actionClass` must stay exported, because `ReviewSession.tsx` imports it (l.4, 42, 198, 387), and this change does not touch that file.
- Collection controls go dark only through `Button` variants: `outline` in `.dark` = `dark:bg-input/30 dark:border-input dark:hover:bg-input/50` (`button.tsx`), which is already token-driven.
- A native `<option>` doesn't inherit the dark background, so `optionClass` stays, on `bg-popover text-popover-foreground` tokens.
- Edit mode of a card is internal state (`draft`, `CollectionCard.tsx:58`) with no prop, so the kitchen sink shows it with a click, not through a new test-only prop.

## What We're NOT Doing

- No new `--warning` token: the notice is informational, so `text-muted-foreground` + the `Info` icon (decision in Plan).
- No shadcn/Radix `select`: CEFR stays a native `<select>` on input tokens (decision in Plan).
- No changes to `ReviewSession.tsx` or the remaining islands with copies of `inputClass`/`actionClass` (`LessonGenerator`, `ProposalReviewItem`, `TooEasyGroup`, `AddWord`, `ProfileForm`), which is deferred D1.
- No shared page-shell component (D2); the `/collection` shell is tokenised in place.
- No replacing `window.confirm` on delete (D3), no copy changes (the "← Dashboard" label stays as on the other pages).
- No Playwright, no new dependency beyond the shadcn files copied into `src/components/ui`.

## Implementation Approach

The 10x-ui order: library → token values → one view → states. Token values already exist (the dashboard change), so phase 2 replaces the shared literals with roles in one place (`shared.tsx`), which also fixes `/review`. Phase 3 builds the view from components, and phase 4 renders the matrix and locks the contract with the guard and a rule. After each visual phase: screenshots at desktop and 375 px, and the scan on the view files (the count must go down).

## Critical Implementation Details

- **twMerge and button overrides:** `cn()` in `Button` merges `className` after `buttonVariants`, so any `bg-*`/`text-*`/`border-*` passed in wins over the variant. Collection buttons must not get colour classes at all; only layout (`w-full`, `h-auto`, etc.) is allowed.
- **`aria-invalid` instead of a red border:** shadcn `Input`/`Textarea` already style `aria-invalid:border-destructive aria-invalid:ring-destructive/20`. The card's validation `problem` should set `aria-invalid` on the field(s) and `aria-describedby` on the message instead of a hand-made `border-red-400/60` on the `<li>`.

## Phase 1: Components

### Overview

Bring in the field and badge primitives through the stack's own path, so that phases 2–3 have something to use (C3).

### Changes Required:

#### 1. shadcn components

**File**: `src/components/ui/input.tsx`, `src/components/ui/textarea.tsx`, `src/components/ui/badge.tsx` (new)

**Intent**: Add the primitives that cover the hand-built fields and badges.

**Contract**: `npx shadcn@latest add input textarea badge`. The files land in `src/components/ui` unmodified (they only use tokens: `border-input`, `focus-visible:ring-ring`, `aria-invalid:*`). If the CLI wants to change `global.css` or `components.json`, reject those edits; the tokens are already there. `Badge` needs `@radix-ui/react-slot` (already in `package.json:27`).

### Success Criteria:

#### Automated Verification:

- The 3 files exist in `src/components/ui` and the hard-coded scan on them finds no palette classes or literals
- `git diff --stat` shows no change in `src/styles/global.css` or `components.json`
- `npm run lint` and `npx astro check` pass

#### Manual Verification:

- None (the components aren't used yet)

**Implementation Note**: After automated verification passes, move on to phase 2; there's nothing to check by hand.

---

## Phase 2: Shared helpers on tokens

### Overview

Replace the literals in `shared.tsx` with token roles in the one place where the collection and `/review` read them (C2, C4, C5).

### Changes Required:

#### 1. Field and action classes

**File**: `src/components/collection/shared.tsx`

**Intent**: `inputClass` matches the look and focus of shadcn `Input` (used by `/review` on its `<select>`/`<input>` and by the collection's CEFR select). `optionClass` uses popover tokens. `actionClass` no longer overrides the `Button` colours.

**Contract**: The exports `inputClass`, `optionClass`, `actionClass` keep their names and types (`string`). `inputClass`: no `focus:outline-none`; the same roles as `input.tsx` (`border-input`, `dark:bg-input/30`, `placeholder:text-muted-foreground`, `focus-visible:border-ring focus-visible:ring-ring/50`, `aria-invalid:border-destructive`), but with ring width `focus-visible:ring-3` instead of `ring-[3px]`: the guard regex `-\[[0-9.]+(px|rem)\]` would flag the arbitrary value in `shared.tsx` (as in `dashboard-states.astro:29`). `optionClass` → `bg-popover text-popover-foreground`. `actionClass` → an empty string, with a comment that it remains only for `ReviewSession` until that view gets its own change.

#### 2. Spinner and ErrorBox

**File**: `src/components/collection/shared.tsx`

**Intent**: The loading and error states read their colour from tokens.

**Contract**: `Spinner` → `border-current/30 border-t-current` (inherits the button text colour). `ErrorBox` → `border-destructive/50 bg-destructive/10 text-destructive`, its retry `Button variant="outline" size="sm"` without `className={actionClass}`. Props unchanged.

### Success Criteria:

#### Automated Verification:

- Hard-coded scan on `src/components/collection/shared.tsx` = 0 hits
- `npm run lint`, `npx astro check` and `npm run build` pass
- `ReviewSession.tsx` has no changes (`git diff --stat src/components/review` is empty)

#### Manual Verification:

- `/review` at desktop and 375 px: the start form (tag `<select>`, number `<input>`), rating buttons and errors are readable, and the select/input focus ring is visible from the keyboard (regression screenshot)
- `/collection`: "Pokaż więcej", "Edytuj" and the other buttons look like the dashboard's `outline` (a residual literal look on the cards is expected until phase 3)

**Implementation Note**: After automated verification passes, pause for manual confirmation of the `/review` screenshots before phase 3.

---

## Phase 3: The collection view

### Overview

Build the page and the island from tokens and components (C1, C2, C3, C5 empty state).

### Changes Required:

#### 1. Page shell and full-page error

**File**: `src/pages/collection.astro`

**Intent**: The same shell as the dashboard card; the read error in `destructive`.

**Contract**: The background stays `bg-cosmic` (a utility built from tokens). The card → `bg-card text-card-foreground border-border` (as `DashboardView.astro:30`), heading `text-foreground` with no gradient, the back link and "Odśwież stronę" → `buttonVariants({ variant: "ghost" | "link", size: "sm" })`. The error block → `border-destructive/50 bg-destructive/10 text-destructive`, `role="alert"` stays.

#### 2. Collection card

**File**: `src/components/collection/CollectionCard.tsx`

**Intent**: The card, fields, badges and actions come from tokens and components; focus is visible on every field.

**Contract**: `<li>` → `border-border bg-card` (no red border when there's a problem). Word `text-foreground`, translation `text-foreground`, meanings and example `text-muted-foreground`, `Field` label `text-muted-foreground`. Word/translation fields → `Input`, meanings/example → `Textarea`, CEFR → native `<select className={inputClass}>` with `optionClass`. Validation problem: `aria-invalid` on the fields + a `text-destructive` message linked by `aria-describedby`. CEFR → `Badge variant="secondary"`, "Opanowane" → `Badge` with `bg-success text-success-foreground` (token roles; if `Badge` has no variant for that, the classes go in `className`, because they are roles, not palette). Save → `Button` default variant with no `className`; the remaining actions `variant="outline"` with no `actionClass`.

#### 3. Tag chips

**File**: `src/components/collection/TagChips.tsx`

**Intent**: The chip and its remove button come from components, with focus and a reasonable tap target.

**Contract**: The chip → `Badge variant="secondary"` (or `outline`), remove → `Button variant="ghost" size="icon"` with a smaller size via layout classes (`size-6`), `aria-label` unchanged. The tag input → `Input`. "Dodaj" → `Button variant="outline"` without `actionClass`.

#### 4. Empty state and notice

**File**: `src/components/collection/CollectionBrowser.tsx`

**Intent**: The empty state gives clear CTAs; the notice is informational without a made-up colour.

**Contract**: Empty state: text `text-muted-foreground`, "Nowa lekcja" → `<a className={buttonVariants()}>`, "Dodaj słowo" → `<a className={buttonVariants({ variant: "outline" })}>`. Notice → `text-muted-foreground` with the `Info` icon, `role="status"` stays. "Pokaż więcej" → `variant="outline"` without `actionClass`.

### Success Criteria:

#### Automated Verification:

- Hard-coded scan on `collection.astro`, `CollectionBrowser.tsx`, `CollectionCard.tsx`, `TagChips.tsx`, `shared.tsx` = 0 hits
- `actionClass` doesn't appear in `src/components/collection/*` outside its definition in `shared.tsx`
- `npm run lint`, `npx astro check` and `npm run build` pass

#### Manual Verification:

- `/collection` at desktop and 375 px with data: card, badges, chips, actions consistent with the dashboard
- Keyboard: Tab goes through every control on a card (including the "×" on a tag and the fields in edit mode), and each has a visible ring
- Edit mode with an empty word shows the message in `destructive` and red fields; Save is disabled
- An empty collection (a user with no cards) shows two CTA buttons

**Implementation Note**: After automated verification passes, pause for manual confirmation of the screenshots before phase 4.

---

## Phase 4: States, gate and guard

### Overview

Render the 7-state matrix on one page, extend the guard to the collection, and leave a rule for the next agent.

### Changes Required:

#### 1. Kitchen sink

**File**: `src/pages/dev/collection-states.astro` (new)

**Intent**: One page, every state of the collection visible at once, used as the visual gate.

**Contract**: The same guard as `dashboard-states.astro:11-14` (404 outside DEV), `Layout` + `bg-cosmic`. Sections: (a) the matrix as a list "state → where shown / N/A with a reason"; (b) `CollectionBrowser client:load` with a fixed `initialPage`: two cards (one with CEFR, tags and `mastered`) + `hasMore: true`; (c) `CollectionBrowser` with an empty page (empty state); (d) the shell's full-page error; (e) a primitives row: `Button` outline/default in default, hover (static class as in `dashboard-states.astro:31-34`), focus (`focusRing`), disabled; `Input` focus and `aria-invalid`; `ErrorBox` with retry; `Spinner` in a button. Edit mode is reached by clicking "Edytuj" on card (b), described in a note on the page. Matrix: default (b), hover (e), focus-visible (e), disabled (e), error (d, e: ErrorBox, aria-invalid), empty (c), loading (e: Spinner in a button; the first load is N/A because it's SSR).

#### 2. Guard

**File**: `scripts/check-ui-literals.mjs`

**Intent**: A failing check instead of a rule people forget.

**Contract**: `FILES` += `src/pages/collection.astro`, `src/components/collection/CollectionBrowser.tsx`, `src/components/collection/CollectionCard.tsx`, `src/components/collection/TagChips.tsx`, `src/components/collection/shared.tsx`, `src/pages/dev/collection-states.astro`. Update the header comment ("dashboard views" → "cleaned views").

#### 3. Agent rule

**File**: `AGENTS.md` (the "UI contract" section, l.50-55, and the `check:ui-literals` description at l.30)

**Intent**: The next agent knows that the collection is under contract and where its kitchen sink is.

**Contract**: The `check:ui-literals` description: "dashboard and collection files". The "Kitchen sink" bullet: add `/dev/collection-states`. A new bullet: "Fields: `Input`/`Textarea` from `src/components/ui`; island helpers (`inputClass`, `optionClass`, `ErrorBox`, `Spinner`) in `src/components/collection/shared.tsx` are on tokens — import them instead of copying; `actionClass` is legacy for `/review` only." Written outside any `<!-- BEGIN @przeprogramowani/10x-cli -->` block (if there is one in the file).

### Success Criteria:

#### Automated Verification:

- `npm run check:ui-literals` passes and covers 9 files
- The guard fails if you temporarily add `text-red-300` to `CollectionCard.tsx` (check, then revert)
- `npm run lint`, `npx astro check` and `npm run build` pass
- `/dev/collection-states` returns 404 in the production preview

#### Manual Verification:

- `/dev/collection-states` at desktop and 375 px: every cell of the matrix is shown or marked N/A with a reason
- Edit mode on the kitchen-sink card (click "Edytuj") screenshotted with a visible focus ring on a field
- A final screenshot of `/review` with no regression compared with phase 2

**Implementation Note**: After automated verification passes, pause for manual confirmation of the screenshots; then `/10x-impl-review`.

---

## Testing Strategy

### Unit Tests:

- None: the change is visual only; `requestJson`, the type guards and `lib/collection` are not touched.

### Integration Tests:

- `npm run smoke` (if it runs locally) still covers `/collection` 302 anonymous; no new assertions.

### Manual Testing Steps:

1. `/collection` with cards: edit, save, cancel, add/remove a tag, "Opanowane", delete, all from the keyboard.
2. A user with no cards: the empty state and both CTAs.
3. `/review`: start a session, rate, see an error (e.g. offline): helpers readable.
4. `/dev/collection-states`: screenshots of the matrix at desktop and 375 px.

## Performance Considerations

None: the same DOM, only classes and wrapper components change; `Badge`/`Input`/`Textarea` don't add new dependencies.

## Migration Notes

Not applicable (no data).

## References

- Research: `context/changes/collection-ui-contract/research.md`
- Contract and tokens: `context/changes/dashboard-ui-contract/plan.md`, `context/changes/dashboard-ui-contract/tokens.md`
- Kitchen-sink pattern: `src/pages/dev/dashboard-states.astro:1-51`
- Tokenised shell: `src/components/dashboard/DashboardView.astro:27-31`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Components

#### Automated

- [x] 1.1 The 3 files exist in `src/components/ui` and the hard-coded scan on them finds no palette classes or literals — 311b1a6
- [x] 1.2 `git diff --stat` shows no change in `src/styles/global.css` or `components.json` — 311b1a6
- [x] 1.3 `npm run lint` and `npx astro check` pass — 311b1a6

### Phase 2: Shared helpers on tokens

#### Automated

- [x] 2.1 Hard-coded scan on `src/components/collection/shared.tsx` = 0 hits — 1faf486
- [x] 2.2 `npm run lint`, `npx astro check` and `npm run build` pass — 1faf486
- [x] 2.3 `ReviewSession.tsx` has no changes (`git diff --stat src/components/review` is empty) — 1faf486

#### Manual

- [x] 2.4 `/review` at desktop and 375 px: start form, rating buttons and errors readable, select/input focus ring visible (regression screenshot) — 1faf486
- [x] 2.5 `/collection`: buttons look like the dashboard's `outline` — 1faf486

### Phase 3: The collection view

#### Automated

- [x] 3.1 Hard-coded scan on the 5 view files = 0 hits — e5eb789
- [x] 3.2 `actionClass` doesn't appear in `src/components/collection/*` outside its definition in `shared.tsx` — e5eb789
- [x] 3.3 `npm run lint`, `npx astro check` and `npm run build` pass — e5eb789

#### Manual

- [x] 3.4 `/collection` at desktop and 375 px with data: card, badges, chips, actions consistent with the dashboard — e5eb789
- [x] 3.5 Keyboard: Tab reaches every control on a card and each has a visible ring — e5eb789
- [x] 3.6 Edit mode with an empty word: message in `destructive`, red fields, Save disabled — e5eb789
- [x] 3.7 An empty collection shows two CTA buttons — e5eb789

### Phase 4: States, gate and guard

#### Automated

- [x] 4.1 `npm run check:ui-literals` passes and covers 9 files — 2267113
- [x] 4.2 The guard fails on a temporary `text-red-300` in `CollectionCard.tsx` (check, then revert) — 2267113
- [x] 4.3 `npm run lint`, `npx astro check` and `npm run build` pass — 2267113
- [x] 4.4 `/dev/collection-states` returns 404 in the production preview — 2267113

#### Manual

- [x] 4.5 `/dev/collection-states` at desktop and 375 px: every cell of the matrix shown or marked N/A with a reason — 2267113
- [x] 4.6 Edit mode on the kitchen-sink card screenshotted with a visible focus ring on a field — 2267113
- [x] 4.7 Final screenshot of `/review` with no regression compared with phase 2 — 2267113
