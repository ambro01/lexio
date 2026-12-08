# Generate UI Contract Implementation Plan

## Overview

Move `/generate` (`src/pages/generate.astro`, `src/components/lesson/LessonGenerator.tsx`, `PdfLessonInput.tsx`, `TooEasyGroup.tsx`) onto the existing UI contract: token roles from `src/styles/global.css`, primitives from `src/components/ui`, island helpers from `src/components/collection/shared.tsx`. Along the way fix the dead "Spróbuj ponownie" button and give the Tekst/PDF tablist the WAI-ARIA keyboard model. End with a `/dev/generate-states` kitchen sink, the guard covering the `/generate` files (CI and pre-commit), and an `AGENTS.md` rule. Charges C1–C5 come from `research.md`; this closes F5 (`/generate` part) from `add-word-ui-contract/follow-ups/review-fixes.md`.

## Current State Analysis

- The 4 view files have 81 hard-coded-scan hits on 46 lines (`generate.astro` 7/4, `LessonGenerator.tsx` 45/25, `PdfLessonInput.tsx` 19/12, `TooEasyGroup.tsx` 10/5). The shared `ProposalReviewItem.tsx` is already at 0.
- `generate.astro:33-48` is the legacy glass shell (`bg-white/10 backdrop-blur-xl text-white`, gradient `h1`, `text-purple-300` links). The tokenised shell to copy is `add.astro:21-28`.
- `LessonGenerator.tsx:48-89` re-declares `ApiResult`/`postJson` (POST-only twin of `requestJson`, drops the status); `:53-56` local `inputClass`/`primaryClass`/`outlineClass`; `:116-147` local palette `ErrorBox`; spinner markup copied at `:270`, `:342`, `:502` and `PdfLessonInput.tsx:257`, `:266`. `PdfLessonInput.tsx:78` and `TooEasyGroup.tsx:23` copy the outline class; `PdfLessonInput.tsx:271-279` is an inline palette error box.
- Native `<input>` (`:410`) and `<textarea>` (`:467`) have `focus:outline-none` and no focus ring.
- Every generate (`:516-523`) and accept (`:357-364`) failure offers retry, including 401/415/400/503 (`proposals.ts`, `proposal-sets.ts`). `canRetry` (`src/lib/utils.ts:14-16`) exists and is used by `AddWord`.
- `role="tablist"` (`:429-454`) has `onClick` only: no arrow keys, both tabs in the Tab order.
- Sticky draft bar `bg-slate-900/80 backdrop-blur-md border-white/10` (`:323`). Under `.dark` `--card`/`--muted`/`--secondary`/`--accent` are translucent; `--background` and `--popover` are solid (`global.css:45-57`).
- Draft state is read from localStorage after hydration (`useReviewDraft`), done state only after a successful POST (`:246`); fixed ids `lesson-tag`, `lesson-tag-suggestions`, `lesson-tab-*`, `lesson-panel-*`, `lesson-text`, `lesson-pdf`, `too-easy-items` collide if a component renders twice on one page.
- Guard `scripts/check-ui-literals.mjs:7-22` lists 14 dashboard/collection/add files; lint-staged `package.json:74` has one merged brace glob for them; CI runs `npm run check:ui-literals`. vitest collects `src/**/*.test.ts`; `src/lib/utils.test.ts` exists.

## Desired End State

`/generate` looks like `/dashboard`, `/collection` and `/add`: `bg-card` shell, `text-foreground` heading, ghost links, default/`outline` buttons with no colour overrides, `Input`/`Textarea` with a visible focus ring, errors in `destructive`, notices in `text-muted-foreground`, a sticky bar on `bg-background/80` that stays readable over scrolled cards. Retry appears only where it can help. The Tekst/PDF tabs are one Tab stop and switch with Left/Right/Home/End. `/dev/generate-states` (dev only) shows all 7 states plus the draft review, too-easy group, PDF file card and done summary. `npm run check:ui-literals` covers 20 files and runs on commit.

Verify: hard-coded scan on the 4 view files + the 2 new dev files = 0; `npm test`, lint, `astro check`, build pass; screenshots at desktop and 375 px of `/generate` (form, draft) and `/dev/generate-states`.

### Key Discoveries:

- `requestJson(url, "POST", payload, isValid)` is a drop-in for `postJson`: same messages and `ApiResult` shape plus `status` (`shared.tsx:7`, `:24-59`).
- `Input` forwards native props, so the tag `<datalist>` keeps working through `list=` (as on `/add`).
- `cn()` uses tailwind-merge: any colour class in a `Button` `className` beats the variant; only layout classes may stay (`flex-1 sm:flex-none`, `h-auto w-full border-dashed py-6`).
- The guard regex flags `ring-[3px]`; write `focus-visible:ring-3 focus-visible:ring-ring/50` (as `shared.tsx:13`).
- Astro cannot pass callbacks to a hydrated island, so the draft/done/too-easy/PDF-card states need a dev wrapper island (pattern: `src/components/dev/ProposalReviewStates.tsx`) and exported presentational pieces (pattern: `SavedMessage` in `AddWord.tsx`).
- `transcribePage` (`PdfLessonInput.tsx:51-76`) returns the `PageTranscription` shape `src/lib/pdf/scan.ts` consumes; it is not a `requestJson` drop-in and stays.

## What We're NOT Doing

- No other legacy shells (`profile`, `review`, `stats`, auth pages, `Welcome.astro`) and no `/review`/`actionClass` work (research D1).
- No copy changes, including the "Spróbuj ponownie." suffix of fallback messages (D2 / add-word F3).
- No shared page-shell component (D3); no change to `ProposalReviewItem` beyond regression checks (D4).
- No new `--warning` token: amber lines become `text-muted-foreground` with an icon.
- No dedup of `isAcceptSetResult` (`LessonGenerator.tsx:107` / `AddWord.tsx:57`); no change to `transcribePage`.
- No change to API endpoints, `review-draft` logic, `useReviewDraft`, `LessonGenerator`'s props, or `shared.tsx`.
- No Playwright, no new dependency, no lodash.

## Implementation Approach

Behaviour first, then pixels, then lock (same order as add-word): phase 1 swaps private helpers for shared ones, fixes the retry rule and adds the tab keyboard model (pure helper, unit-tested); phase 2 puts the shell and the three islands on role tokens and extracts the presentational pieces the kitchen sink needs; phase 3 renders the state matrix and extends the guard and the rule. After each visual phase: the scan on the view files (count goes down) and screenshots at desktop and 375 px.

## Critical Implementation Details

- **Roving tabIndex and disabled tabs.** Tabs are `disabled` while generating; arrow keys must not move focus then (the handler is a no-op when `generating`). Activation follows focus (automatic tabs): the arrow key both focuses and selects the new tab, and focus is moved with the tab button's ref after `setSource`.
- **Sticky bar stays solid.** Do not use `bg-card`/`bg-muted` on the sticky bar (translucent under `.dark`); the screenshot in phase 2 must show a card scrolled under the bar.

## Phase 1: Shared helpers, retry rule and tab keyboard

### Overview

`LessonGenerator` and `PdfLessonInput` stop copying the island kit, fields get a focus ring, retry is offered only when it can succeed, and the source tabs get the WAI-ARIA keyboard model (C3, C4).

### Changes Required:

#### 1. Tab navigation helper

**File**: `src/lib/utils.ts`, `src/lib/utils.test.ts`

**Intent**: One pure function for the tablist key model, so the keyboard behaviour is unit-tested without a DOM.

**Contract**: `export function nextTabIndex(key: string, current: number, count: number): number | null` — `ArrowRight` → next (wraps to 0), `ArrowLeft` → previous (wraps to `count - 1`), `Home` → 0, `End` → `count - 1`, any other key → `null`. Tests cover each key, both wraps, and an unrelated key.

#### 2. LessonGenerator on the shared kit

**File**: `src/components/lesson/LessonGenerator.tsx`

**Intent**: Use the tokenised helpers and primitives instead of local copies; retry only for retryable statuses.

**Contract**: Import `requestJson`, `ErrorBox`, `Spinner` from `@/components/collection/shared`, `Input`/`Textarea` from `@/components/ui/*`, `canRetry` from `@/lib/utils`. Delete local `ApiResult`, `NETWORK_ERROR`, `inputClass`, `postJson`, `ErrorBox`. The 3 copied spinners → `<Spinner />`. Tag field → `Input` (with `list=`), lesson text → `Textarea` (`rows={10}`), props unchanged. `generateError` and `acceptError` become `{ message: string; retry: boolean } | null`, set from `canRetry(result.status)`; each `ErrorBox` gets `onRetry` only when `retry`. `primaryClass`/`outlineClass` stay until phase 2.

#### 3. Tablist keyboard model

**File**: `src/components/lesson/LessonGenerator.tsx`

**Intent**: The tabs behave as WAI-ARIA tabs: one Tab stop, arrow keys move between tabs, focus is visible.

**Contract**: Each `role="tab"` button gets `tabIndex={source === tab ? 0 : -1}`, a ref, and `onKeyDown` using `nextTabIndex(event.key, SOURCES.indexOf(source), SOURCES.length)`: on a non-null result `preventDefault`, `setSource(SOURCES[next])`, focus that tab's button. Ignored while `generating`. Tab buttons get `outline-none focus-visible:ring-3 focus-visible:ring-ring/50`. `aria-selected`/`aria-controls`/`tabpanel` wiring unchanged.

#### 4. PDF error on the shared ErrorBox

**File**: `src/components/lesson/PdfLessonInput.tsx`

**Intent**: The PDF error uses the same destructive box as every other island error.

**Contract**: Replace the inline error `<p>` (`:271-279`) with `<ErrorBox message={status.message} />` (no `onRetry`: picking the file again is the retry). The 2 copied spinners → `<Spinner />`. Drop the now-unused `CircleAlert` import. `outlineClass` stays until phase 2.

### Success Criteria:

#### Automated Verification:

- `npm test` passes, including the new `nextTabIndex` cases
- `LessonGenerator.tsx` defines no `postJson`, `ErrorBox`, `inputClass` or `NETWORK_ERROR`, and no file in `src/components/lesson/` contains `border-t-white` (grep)
- `npm run lint`, `npx astro check` and `npm run build` pass

#### Manual Verification:

- `/generate` without `OPENROUTER_API_KEY`: "Generuj" shows the 503 message with no retry button
- Network failure (dev server stopped mid-session) on Generuj shows the message with a retry button
- Keyboard: Tab reaches the tag field and textarea with a visible focus ring; tag suggestions still work; Tab lands on the active tab only, Left/Right/Home/End switch tabs and the panel follows
- PDF tab: picking a non-PDF file shows the error in the destructive box with no retry button

**Implementation Note**: After automated verification passes, pause for manual confirmation before phase 2.

---

## Phase 2: View on tokens

### Overview

The page shell and the three islands read role tokens and use `ui` primitives with no colour overrides; the draft header and done summary become exported presentational components; DOM ids are unique per instance (C1, C2, C5 prep).

### Changes Required:

#### 1. Page shell

**File**: `src/pages/generate.astro`

**Intent**: The same shell as `/add`.

**Contract**: Copy `add.astro:21-28`: card `bg-card text-card-foreground border-border` (no `bg-white/10`, `backdrop-blur-xl`, `text-white`), keep `max-w-3xl`; `h1` `text-foreground` with no gradient; both links ("Dodaj pojedyncze słowo", "← Dashboard") → `buttonVariants({ variant: "ghost", size: "sm" })`. `bg-cosmic` stays.

#### 2. Presentational pieces

**File**: `src/components/lesson/LessonGenerator.tsx`

**Intent**: The sticky draft header and the done summary can be rendered with fixed props by the kitchen sink, without test-only props on `LessonGenerator`.

**Contract**: `export function DraftHeader({ tagName, toSave, rejected, acceptable, saving, onAccept, onDiscard }: { tagName: string; toSave: number; rejected: number; acceptable: boolean; saving: boolean; onAccept: () => void; onDiscard: () => void })` — the sticky bar of `:323-354`. `export function DoneSummary({ tagName, result, onNewLesson }: { tagName: string; result: AcceptSetResult; onNewLesson: () => void })` — `:278-289`. `LessonGenerator` renders both; behaviour unchanged.

#### 3. LessonGenerator on tokens

**File**: `src/components/lesson/LessonGenerator.tsx`

**Intent**: Actions use `Button` variants as they are; text, notices and tabs use role classes.

**Contract**: Delete `primaryClass`/`outlineClass`. Generuj, Akceptuj zestaw, Nowa lekcja → default variant (Akceptuj keeps only `flex-1 sm:flex-none`); Odrzuć szkic → `outline`, no `className`. Sticky bar → `border-border bg-background/80 backdrop-blur-md`. `text-blue-100/*` → `text-muted-foreground`, `text-white` → `text-foreground`. Blocking hint and over-limit counter → `text-destructive`. Profile hint link → `text-primary hover:underline`. Notice box (`:509`) → `border-border bg-muted text-muted-foreground`. Tablist container → `border-border bg-muted`; active tab `bg-primary text-primary-foreground`, inactive `text-muted-foreground hover:bg-accent hover:text-accent-foreground`. Ids via `useId()`: tag input, datalist, textarea, tab and panel ids.

#### 4. PdfLessonInput on tokens

**File**: `src/components/lesson/PdfLessonInput.tsx`

**Intent**: File card, warnings and progress on role classes; warnings readable without a new token.

**Contract**: Delete `outlineClass`; "Zmień plik" and "Wybierz plik PDF" → `outline` variant (the latter keeps only `h-auto w-full border-dashed py-6`). File card → `border-border bg-muted`; `FileText` icon `text-primary`; file name `text-foreground`; word count / scan pages `text-muted-foreground`. Truncated and unreadable-pages lines → `text-muted-foreground` with a leading `TriangleAlert` icon in `text-primary` (`flex items-center gap-2`, icon `size-4 shrink-0`). Progress lines `text-muted-foreground`. File input id via `useId()`.

#### 5. TooEasyGroup on tokens

**File**: `src/components/lesson/TooEasyGroup.tsx`

**Intent**: Group shell and actions on role classes; unique ids.

**Contract**: Delete `actionClass`; both actions `outline` variant with no `className`. Section → `border-border bg-muted`. Toggle → `text-foreground hover:text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50`; problem count `text-destructive`; rejected status line `text-muted-foreground`. `too-easy-items` id via `useId()` (used by `aria-controls` and the `<ul>`).

### Success Criteria:

#### Automated Verification:

- Hard-coded scan on `generate.astro`, `LessonGenerator.tsx`, `PdfLessonInput.tsx`, `TooEasyGroup.tsx` = 0 hits
- No literal `id="lesson-` or `"too-easy-items"` left in `src/components/lesson/` (grep)
- `npm test`, `npm run lint`, `npx astro check` and `npm run build` pass
- `ProposalReviewItem.tsx` has no changes (`git diff --stat` empty for it)

#### Manual Verification:

- `/generate` at desktop and 375 px: form (Tekst and PDF tabs), generating status, draft review with too-easy group open, notice, done summary — consistent with `/add` and `/collection`
- Sticky bar over a scrolled card: text readable, no card text showing through
- PDF tab with a loaded file: file card readable; a truncated file shows the muted warning with its icon
- Keyboard focus ring visible on tabs, too-easy toggle and every button

**Implementation Note**: After automated verification passes, pause for manual confirmation of the screenshots before phase 3.

---

## Phase 3: States, guard and rule

### Overview

Render the 7-state matrix on one page, put `/generate` under the guard in CI and pre-commit, and leave a rule for the next agent (C5).

### Changes Required:

#### 1. Dev wrapper island

**File**: `src/components/dev/GenerateDraftStates.tsx` (new)

**Intent**: Hold draft state so the kitchen sink shows interactive draft-review pieces without test-only props.

**Contract**: Default export taking fixed props (`items: DraftItem[]`, `tooEasy: number[]`, `level: CefrLevel | null`, `pdf: PdfText[]`). Keeps items in `useState`; renders: `DraftHeader` in three variants (acceptable, blocking hint, saving), the skipped notice and profile hint, `TooEasyGroup` with `ProposalReviewItem` via `renderItem` (reject-all/undo wired locally), the `PdfLessonInput` file card for each `pdf` entry (`onText` local), and `DoneSummary`. Used only by `/dev/generate-states`. On tokens (guarded).

#### 2. Kitchen sink

**File**: `src/pages/dev/generate-states.astro` (new)

**Intent**: One page with every state of `/generate`, used as the visual gate.

**Contract**: Same 404 guard, frame and `shell` as `add-states.astro`. Sections: (a) matrix list "state → where shown / N/A with reason"; (b) `LessonGenerator client:load` with tag suggestions and `level="B1"`, (c) with `tagNames=[]` and `level={null}` (empty); a Generuj here fails without a session (401 → error, no retry), picking a PDF shows reading/progress and a non-PDF shows the PDF error; (d) `GenerateDraftStates client:load` with ~4 items (one too easy, one with an empty word → problem), PDF cards: plain, truncated, scan with unreadable pages; (e) primitives: `Button` default/outline in hover (static class), focus (`focusRing`), disabled, loading (`Spinner`); `Input`/`Textarea` disabled and `aria-invalid`; `ErrorBox` with and without retry. Matrix: default (b, d), hover (e), focus-visible (e; tabs by keyboard in b), disabled (e), error (b after Generuj, d problem, e), empty (c, no suggestions / no level hint in d), loading (e; "Generuję…" after Generuj in b, PDF reading in b). Scanning progress: N/A here (needs a scanned PDF and the transcription endpoint) — stated in the matrix.

#### 3. Guard and pre-commit

**File**: `scripts/check-ui-literals.mjs`, `package.json`

**Intent**: The contract fails a check for `/generate` too, in CI and on commit.

**Contract**: `FILES` += `src/pages/generate.astro`, `src/components/lesson/LessonGenerator.tsx`, `src/components/lesson/PdfLessonInput.tsx`, `src/components/lesson/TooEasyGroup.tsx`, `src/components/dev/GenerateDraftStates.tsx`, `src/pages/dev/generate-states.astro` (20 files). Header comment: "dashboard, collection, add and generate". lint-staged: extend the single brace glob (`package.json:74`) so it matches every `FILES` entry — one key, no second entry.

#### 4. Agent rule

**File**: `AGENTS.md` ("UI contract" section)

**Intent**: The next agent knows `/generate` is under the contract and where its kitchen sink is.

**Contract**: Kitchen-sink bullet: add `/dev/generate-states`; `check:ui-literals` text: "dashboard, collection, add and generate files". One line: tablists follow the WAI-ARIA keyboard model via `nextTabIndex` (`src/lib/utils.ts`); sticky bars use `bg-background/80` (card/muted are translucent under `.dark`). Written above the 10x-cli managed block.

### Success Criteria:

#### Automated Verification:

- `npm run check:ui-literals` passes and covers 20 files
- The guard fails on a temporary `text-amber-200` in `PdfLessonInput.tsx` (check, then revert)
- Staging only `src/components/lesson/TooEasyGroup.tsx` runs the guard in lint-staged (`npx lint-staged --debug` or a dry commit shows the guard task once)
- `npm test`, `npm run lint`, `npx astro check` and `npm run build` pass
- `/dev/generate-states` returns 404 in the production preview

#### Manual Verification:

- `/dev/generate-states` at desktop and 375 px: every cell of the matrix shown or marked N/A with a reason; two `LessonGenerator` instances work independently (tabs, fields)
- Too-easy group in the kitchen sink: reject all, undo, expand with a problem item — focus ring visible
- Final `/generate` and `/add` screenshots with no regression compared with phase 2

**Implementation Note**: After automated verification passes, pause for manual confirmation of the screenshots; then `/10x-impl-review`.

---

## Testing Strategy

### Unit Tests:

- `nextTabIndex`: ArrowRight/ArrowLeft with wrap at both ends, Home, End, unrelated key → `null`.
- Existing `canRetry` and `review-draft.test.ts` keep passing (no logic change there).

### Integration Tests:

- `npm run smoke` (if it runs locally) still covers `/generate` 302 anonymous; no new assertions.

### Manual Testing Steps:

1. `/generate` signed in, keyboard only: tag (pick a suggestion), switch tabs with arrows, paste text, Generuj, edit a card, reject one, open too-easy group, reject all, undo, Akceptuj zestaw, Nowa lekcja.
2. Without `OPENROUTER_API_KEY`: 503 message, no retry button. Network failure: retry button present.
3. PDF tab: text PDF (file card), long PDF (truncated warning), non-PDF (error box).
4. Scroll a long draft: sticky bar stays readable.
5. `/dev/generate-states`: screenshots of the matrix at desktop and 375 px.

## Performance Considerations

None: same DOM, only classes, ids and component boundaries change; no new dependency.

## Migration Notes

Not applicable (no data; localStorage draft format unchanged).

## References

- Research: `context/changes/generate-ui-contract/research.md`
- Previous contract change: `context/archive/2026-12-08-add-word-ui-contract/plan.md`
- Tokenised shell: `src/pages/add.astro:21-28`
- Kitchen-sink pattern: `src/pages/dev/add-states.astro`, `src/components/dev/ProposalReviewStates.tsx`
- Shared helpers: `src/components/collection/shared.tsx:7-118`; `canRetry` `src/lib/utils.ts:14-16`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Shared helpers, retry rule and tab keyboard

#### Automated

- [x] 1.1 `npm test` passes, including the new `nextTabIndex` cases — 1fa697e
- [x] 1.2 `LessonGenerator.tsx` defines no `postJson`, `ErrorBox`, `inputClass` or `NETWORK_ERROR`, and no lesson file contains `border-t-white` (grep) — 1fa697e
- [x] 1.3 `npm run lint`, `npx astro check` and `npm run build` pass — 1fa697e

#### Manual

- [x] 1.4 `/generate` without `OPENROUTER_API_KEY`: 503 message with no retry button — 8a81e7a
- [x] 1.5 Network failure on Generuj shows the message with a retry button — 8a81e7a
- [x] 1.6 Keyboard: focus ring on tag field and textarea, suggestions work, one Tab stop on tabs, Left/Right/Home/End switch tabs — 8a81e7a
- [x] 1.7 PDF tab: a non-PDF file shows the destructive error box with no retry button — 8a81e7a

### Phase 2: View on tokens

#### Automated

- [x] 2.1 Hard-coded scan on `generate.astro`, `LessonGenerator.tsx`, `PdfLessonInput.tsx`, `TooEasyGroup.tsx` = 0 hits — bfe75e3
- [x] 2.2 No literal `id="lesson-` or `"too-easy-items"` left in `src/components/lesson/` (grep) — bfe75e3
- [x] 2.3 `npm test`, `npm run lint`, `npx astro check` and `npm run build` pass — bfe75e3
- [x] 2.4 `ProposalReviewItem.tsx` has no changes — bfe75e3

#### Manual

- [x] 2.5 `/generate` at desktop and 375 px: form, generating, draft with too-easy group, notice, done summary consistent with `/add` and `/collection` — 8a81e7a
- [x] 2.6 Sticky bar over a scrolled card: readable, nothing shows through — 8a81e7a
- [x] 2.7 PDF file card readable; truncated file shows the muted warning with its icon — 8a81e7a
- [x] 2.8 Focus ring visible on tabs, too-easy toggle and every button — 8a81e7a

### Phase 3: States, guard and rule

#### Automated

- [x] 3.1 `npm run check:ui-literals` passes and covers 20 files — 8a81e7a
- [x] 3.2 The guard fails on a temporary `text-amber-200` in `PdfLessonInput.tsx` (check, then revert) — 8a81e7a
- [x] 3.3 Staging only `TooEasyGroup.tsx` runs the guard once in lint-staged — 8a81e7a
- [x] 3.4 `npm test`, `npm run lint`, `npx astro check` and `npm run build` pass — 8a81e7a
- [x] 3.5 `/dev/generate-states` returns 404 in the production preview — 8a81e7a

#### Manual

- [x] 3.6 `/dev/generate-states` at desktop and 375 px: every matrix cell shown or N/A with a reason; two `LessonGenerator` instances independent — 8a81e7a
- [x] 3.7 Kitchen-sink too-easy group: reject all, undo, problem item expands; focus ring visible — 8a81e7a
- [x] 3.8 Final `/generate` and `/add` screenshots with no regression compared with phase 2 — 8a81e7a
