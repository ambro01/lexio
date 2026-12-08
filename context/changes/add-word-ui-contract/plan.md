# Add Word UI Contract Implementation Plan

## Overview

Move `/add` (`src/pages/add.astro`, `src/components/manual/AddWord.tsx` and the card it renders, `src/components/lesson/ProposalReviewItem.tsx`) onto the existing UI contract: token roles from `src/styles/global.css`, primitives from `src/components/ui`, island helpers from `src/components/collection/shared.tsx`. Along the way fix the dead "Spróbuj ponownie" button (offered on 503/401, where it can never succeed). End with a `/dev/add-states` kitchen sink, the guard covering the `/add` files (in CI and in the pre-commit hook), and an `AGENTS.md` rule. Charges C1–C5 come from `research.md`.

## Current State Analysis

- The 3 view files have 64 hard-coded-scan hits (6 + 25 + 33) and 0 role-token classes (research "View → source").
- `AddWord.tsx:36-77` re-declares `ApiResult` and `postJson` (a POST-only twin of `requestJson`, `shared.tsx:7,24-59`); `:41-44` local `inputClass`/`primaryClass`/`outlineClass`; `:104-139` local `Spinner`/`ErrorBox`. The 5 `Button`s get palette overrides; 3 native fields have `focus:outline-none` (no ring).
- `AddWord.tsx:187-189` sets `retry: true` for every non-409 fill failure; `:420-428` always offers retry on a save failure. The endpoints answer: word-fill 400/401/415/409/503/502/504 (`word-fill.ts`), proposal-sets 400/401/415/503/500 (`proposal-sets.ts`).
- `ProposalReviewItem.tsx:30-37` has local `inputClass`, `actionClass` and a `Badge` that shadows `src/components/ui/badge.tsx`; 4 native fields; a red-border `<li>` for a validation problem; "Gotowe" with `bg-purple-600`. It is also rendered by `/generate` (`LessonGenerator.tsx:304`), including the rejected-row variant (`decision !== "accept"`, l.66-86) that `/add` never shows.
- Tokenised templates already exist: page shell `collection.astro:35-41`; card `CollectionCard.tsx:75` (`invalidProps` → `aria-invalid` + `aria-describedby`), `:146-147` (`Badge variant="secondary"`, role classes on a badge).
- Guard `scripts/check-ui-literals.mjs:7-17` lists 9 dashboard + collection files; lint-staged (`package.json:74-76`) runs it only for dashboard paths; CI runs it (`.github/workflows/ci.yml:21`).
- vitest collects only `src/**/*.test.ts` (`vitest.config.ts`).

## Desired End State

`/add` looks like `/dashboard` and `/collection`: `bg-card` shell, `text-foreground` heading, ghost "← Dashboard" link, default/`outline` buttons with no class overrides, `Input`/`Textarea` with a visible focus ring, `Badge` from `ui`, errors in `destructive`, the saved check in `text-success` and the merged info icon in `text-primary`. A retry button appears only where retrying can help (network failure, 500, 502, 504). The `ProposalReviewItem` card on `/generate` picks up the same look. `/dev/add-states` (dev only) shows all 7 states plus the view's own states. `npm run check:ui-literals` covers the `/add` files and runs on commit for every guarded file.

Verify: the hard-coded scan on the 3 view files plus the kitchen sink files = 0; `npm test`, lint, `astro check` and build pass; screenshots at desktop and 375 px of `/add`, `/dev/add-states` and `/generate` (regression).

### Key Discoveries:

- `requestJson(url, "POST", payload, isValid)` is a drop-in for `postJson` (same messages, same `ApiResult` shape; only adds 204 handling, which these endpoints never send).
- `Input` forwards every native prop, so the tag `<datalist>` keeps working through `list="add-tag-suggestions"`.
- `cn()` uses tailwind-merge: any `bg-*`/`text-*`/`border-*` in a `Button` `className` wins over the variant. Only layout classes (`flex-1 sm:flex-none`) may stay.
- Astro cannot pass callbacks to a hydrated island, and the filled/saved states are internal `AddWord` state, so the kitchen sink needs a dev-only wrapper island for `ProposalReviewItem` and an exported `SavedMessage` for the saved states (no test-only props on `AddWord`).
- The guard regex flags `ring-[3px]`; class strings written in guarded files use `focus-visible:ring-3` (as `shared.tsx:13`).

## What We're NOT Doing

- No other `/generate` islands (`LessonGenerator`, `PdfLessonInput`, `TooEasyGroup`) and no `ProfileForm` (research D1); `/generate` changes only through the shared card.
- No shared page-shell component (D2); `/review` and `actionClass` stay as they are (D3).
- No new `--warning` token: the merged message is informational (`text-primary` icon).
- No change to `ProposalReviewItem`'s props or `AddWord`'s props; no copy changes; no change to the API endpoints or their status codes.
- No moving `shared.tsx` out of `src/components/collection/` (rename is out of scope; only its stale header comment is corrected).
- No Playwright, no new dependency.

## Implementation Approach

Behaviour first, then pixels, then lock: phase 1 swaps `AddWord`'s private helpers for the shared ones and fixes the retry rule (a small, unit-tested behaviour change); phase 2 puts the page shell, the island and the shared card on role tokens; phase 3 renders the state matrix and extends the guard and the rule. After each visual phase: the scan on the view files (count goes down) and screenshots at desktop and 375 px.

## Critical Implementation Details

- **Retry is decided by status, not by message.** `requestJson` returns `status: null` for a network failure; `canRetry(null)` must be `true`. The 409 fill case keeps its own message (`IN_COLLECTION`) and no retry, which `canRetry(409) === false` already gives.
- **Rejected row in `ProposalReviewItem`** (l.66-86) is visible only on `/generate`; it must be tokenised too (the guard scans the whole file), and the `/generate` regression screenshot must include one rejected row.

## Phase 1: Shared helpers and retry rule

### Overview

`AddWord` stops copying the island kit and gets fields with a focus ring; the retry button is offered only when retrying can succeed (C3, C5 retry).

### Changes Required:

#### 1. Retry rule

**File**: `src/lib/utils.ts`, `src/lib/utils.test.ts` (new)

**Intent**: One pure predicate that says whether a failed request is worth retrying, shared by fill and save.

**Contract**: `export function canRetry(status: number | null): boolean` — `true` for `null` (network), `500`, `502`, `504`; `false` for everything else (including 400, 401, 409, 415, 503). Test covers each of those statuses.

#### 2. AddWord on the shared kit

**File**: `src/components/manual/AddWord.tsx`

**Intent**: Use the tokenised helpers and primitives instead of local copies, so fixes in `shared.tsx` reach `/add`.

**Contract**: Import `ApiResult` (if still needed), `requestJson`, `ErrorBox`, `Spinner` from `@/components/collection/shared`, and `Input`/`Textarea` from `src/components/ui`. Delete local `ApiResult`, `NETWORK_ERROR`, `inputClass`, `postJson`, `Spinner`, `ErrorBox`. The 3 native fields → `Input` (word, tag with `list=`) and `Textarea` (context), props unchanged. Fill failure → `{ message, retry: canRetry(status) }` (409 keeps `IN_COLLECTION`); the save `ErrorBox` gets `onRetry` only when `canRetry(status)` — store the save error as `{ message, retry }` like the fill one. `primaryClass`/`outlineClass` stay for now (phase 2).

#### 3. Header comment

**File**: `src/components/collection/shared.tsx`

**Intent**: The header (l.1) says "same patterns as AddWord", which becomes backwards.

**Contract**: Comment only: helpers shared by the islands (collection, review, add). No code change.

### Success Criteria:

#### Automated Verification:

- `npm test` passes, including the new `canRetry` cases
- `AddWord.tsx` defines no `postJson`, `Spinner`, `ErrorBox` or `inputClass` (grep)
- `npm run lint`, `npx astro check` and `npm run build` pass

#### Manual Verification:

- `/add` without `OPENROUTER_API_KEY`: "Uzupełnij" shows "Uzupełnianie AI nie jest skonfigurowane." with no retry button
- `/add` with the dev server stopped mid-session (network failure) shows the message with a retry button
- Keyboard: Tab to word, context and tag fields shows a visible focus ring; the tag field still offers suggestions

**Implementation Note**: After automated verification passes, pause for manual confirmation before phase 2.

---

## Phase 2: View on tokens

### Overview

The page shell, the island's text and buttons, and the shared card read role tokens and use `ui` primitives (C1, C2, C4).

### Changes Required:

#### 1. Page shell

**File**: `src/pages/add.astro`

**Intent**: The same shell as `/collection`.

**Contract**: Copy `collection.astro:35-41`: card `bg-card text-card-foreground border-border` (no `bg-white/10`, `backdrop-blur-xl`, `text-white`), keep `max-w-xl`; heading `text-foreground` with no gradient; "← Dashboard" → `buttonVariants({ variant: "ghost", size: "sm" })`. `bg-cosmic` stays.

#### 2. Island text, buttons and saved message

**File**: `src/components/manual/AddWord.tsx`

**Intent**: Actions use `Button` variants as they are; text uses role classes; the saved state becomes a reusable component for the kitchen sink.

**Contract**: Delete `primaryClass`/`outlineClass`. Fill button: `variant={fill ? "outline" : "default"}`, no `className`; Save: default variant, `className="flex-1 sm:flex-none"` only; Odrzuć and "Dodaj kolejne": `outline` / default with no colour classes. Labels and status/notes (`:277`, `:296`, `:325`, `:373`, `:414`) → `text-muted-foreground`. Extract `export function SavedMessage({ word, merged, tagged }: { word: string; merged: boolean; tagged: boolean })` rendering the two `role="status"` paragraphs: heading `text-foreground`, check `text-success`, merged `Info` icon `text-primary`. `AddWord` renders `<SavedMessage …/>` plus the "Dodaj kolejne" button.

#### 3. Shared card

**File**: `src/components/lesson/ProposalReviewItem.tsx`

**Intent**: The card follows the `CollectionCard` contract; focus visible on every field; the validation problem is tied to the fields.

**Contract**: Delete local `inputClass`, `actionClass`, `Badge`; import `Badge` from `@/components/ui/badge`, `Input`/`Textarea` from `src/components/ui`. `<li>` (both variants) → `border-border bg-card`, no red border on problem. Word `text-foreground`, translation `text-foreground`, note/meanings/example/`Field` label `text-muted-foreground`; rejected row word `text-muted-foreground line-through`. Badges: CEFR `variant="secondary"`, "W kolekcji — dostanie tag" `variant="outline"`, "poprawione" `variant="outline"` with `text-primary` (role class), reject label `variant="secondary"`. 4 fields → `Input` (word, translation) / `Textarea` (meanings, example), `aria-invalid` + `aria-describedby={problemId}` on the fields when `problem` is set (same `invalidProps` approach as `CollectionCard.tsx:75`). Problem `<p id={problemId}>` → `text-destructive`. "Gotowe" → default variant, no `className`; all other buttons `outline` with no `className`. Props unchanged.

### Success Criteria:

#### Automated Verification:

- Hard-coded scan on `add.astro`, `AddWord.tsx`, `ProposalReviewItem.tsx` = 0 hits
- `npm test`, `npm run lint`, `npx astro check` and `npm run build` pass
- `LessonGenerator.tsx` has no changes (`git diff --stat src/components/lesson/LessonGenerator.tsx` empty)

#### Manual Verification:

- `/add` at desktop and 375 px: idle form, filled card (view and edit mode), corrected-word note, saved and saved-merged messages consistent with `/collection`
- Edit mode with an empty word: message in `destructive`, red fields, Save disabled
- `/generate` regression at desktop and 375 px: the review list (accepted card, one rejected row, edit mode) is readable and consistent; the rest of the page unchanged

**Implementation Note**: After automated verification passes, pause for manual confirmation of the `/add` and `/generate` screenshots before phase 3.

---

## Phase 3: States, guard and rule

### Overview

Render the 7-state matrix on one page, put `/add` under the guard in CI and pre-commit, and leave a rule for the next agent (C5).

### Changes Required:

#### 1. Dev wrapper island

**File**: `src/components/dev/ProposalReviewStates.tsx` (new)

**Intent**: Hold `ProposalReviewItem` state so the kitchen sink can show interactive cards without test-only props.

**Contract**: Default export taking a fixed list of `{ label, item: DraftItem, allowReject, note? }`; keeps each item in `useState`, wires `onEdit`/`onRevert`/`onDecision` locally. Used only by `/dev/add-states`. On tokens (it is guarded).

#### 2. Kitchen sink

**File**: `src/pages/dev/add-states.astro` (new)

**Intent**: One page with every state of `/add`, used as the visual gate.

**Contract**: Same 404 guard and frame as `collection-states.astro:11-18` (`Layout` + `bg-cosmic`, card shell as in `add.astro`). Sections: (a) the matrix list "state → where shown / N/A with reason"; (b) `AddWord client:load` with tag suggestions and (c) with `tagNames=[]` (idle / no suggestions = the view's "empty"); a fill here fails without a session, which shows the error state; (d) `ProposalReviewStates client:load` with: a manual card in view mode with a "poprawione z:" note, an `inCollection` card, a card with an empty word (problem → `aria-invalid`), and an accept + rejected pair with `allowReject` (the `/generate` variants); (e) `SavedMessage` saved and merged; (f) primitives row: `Button` default/outline in hover (static class), focus (`focusRing` as in `dashboard-states.astro`), disabled; `Input` disabled and `aria-invalid`; `ErrorBox` with and without retry; `Spinner` in a button. Matrix: default (b, d), hover (f), focus-visible (f; d edit mode by click), disabled (f), error (b after a fill, d problem, f ErrorBox), empty (c), loading (f; the "Uzupełniam…" status shown by clicking in b).

#### 3. Guard and pre-commit

**File**: `scripts/check-ui-literals.mjs`, `package.json`

**Intent**: The contract fails a check instead of relying on memory, also on commit for every guarded view.

**Contract**: `FILES` += `src/pages/add.astro`, `src/components/manual/AddWord.tsx`, `src/components/lesson/ProposalReviewItem.tsx`, `src/components/dev/ProposalReviewStates.tsx`, `src/pages/dev/add-states.astro` (14 files). Header comment lists "dashboard, collection, add". lint-staged: replace the dashboard-only glob with one that matches every file in `FILES` (the script ignores the appended file names, so over-matching is harmless).

#### 4. Agent rule

**File**: `AGENTS.md` ("UI contract" section and the `check:ui-literals` description)

**Intent**: The next agent knows `/add` is under the contract, where its kitchen sink is, and that `ProposalReviewItem` is shared with `/generate`.

**Contract**: `check:ui-literals` description: "dashboard, collection and add files". Kitchen-sink bullet: add `/dev/add-states`. One line: `ProposalReviewItem` is shared by `/add` and `/generate` and is under the contract; island requests use `requestJson` from `shared.tsx`, and a retry button is offered only when `canRetry(status)` (`src/lib/utils.ts`). Written outside any 10x-cli managed block.

### Success Criteria:

#### Automated Verification:

- `npm run check:ui-literals` passes and covers 14 files
- The guard fails on a temporary `text-red-300` in `ProposalReviewItem.tsx` (check, then revert)
- Staging only `src/components/collection/CollectionCard.tsx` runs the guard in lint-staged (`npx lint-staged --debug` or a dry commit shows the guard task)
- `npm test`, `npm run lint`, `npx astro check` and `npm run build` pass
- `/dev/add-states` returns 404 in the production preview

#### Manual Verification:

- `/dev/add-states` at desktop and 375 px: every cell of the matrix is shown or marked N/A with a reason
- Edit mode on a kitchen-sink card (click "Edytuj") screenshotted with a visible focus ring on a field
- Final `/generate` screenshot with no regression compared with phase 2

**Implementation Note**: After automated verification passes, pause for manual confirmation of the screenshots; then `/10x-impl-review`.

---

## Testing Strategy

### Unit Tests:

- `canRetry`: `null`, 500, 502, 504 → true; 400, 401, 409, 415, 503 → false.
- Existing `manual-word.test.ts` and `review-draft.test.ts` keep passing (no logic change there).

### Integration Tests:

- `npm run smoke` (if it runs locally) still covers `/add` 302 anonymous; no new assertions.

### Manual Testing Steps:

1. `/add` signed in: type a word, Uzupełnij, edit the card, Gotowe, Przywróć oryginał, add a tag from suggestions, Zapisz, Dodaj kolejne — all from the keyboard.
2. A word already in the collection (409) and a word that merges on save (saved-merged message).
3. Without `OPENROUTER_API_KEY`: 503 message, no retry button.
4. `/generate`: generate from pasted text, edit one card, reject one, undo.
5. `/dev/add-states`: screenshots of the matrix at desktop and 375 px.

## Performance Considerations

None: the same DOM, only classes and wrapper components change; no new dependency.

## Migration Notes

Not applicable (no data).

## References

- Research: `context/changes/add-word-ui-contract/research.md`
- Previous contract change: `context/archive/2026-12-06-collection-ui-contract/plan.md` (Phase 3 card contract, Phase 4 kitchen sink)
- Tokenised shell: `src/pages/collection.astro:35-41`
- Card pattern: `src/components/collection/CollectionCard.tsx:75, 146-147`
- Kitchen-sink pattern: `src/pages/dev/collection-states.astro`, `src/pages/dev/dashboard-states.astro`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Shared helpers and retry rule

#### Automated

- [x] 1.1 `npm test` passes, including the new `canRetry` cases — 074cedd
- [x] 1.2 `AddWord.tsx` defines no `postJson`, `Spinner`, `ErrorBox` or `inputClass` (grep) — 074cedd
- [x] 1.3 `npm run lint`, `npx astro check` and `npm run build` pass — 074cedd

#### Manual

- [x] 1.4 `/add` without `OPENROUTER_API_KEY`: 503 message with no retry button
- [x] 1.5 `/add` network failure shows the message with a retry button
- [x] 1.6 Keyboard: word, context and tag fields show a visible focus ring; tag suggestions still work

### Phase 2: View on tokens

#### Automated

- [x] 2.1 Hard-coded scan on `add.astro`, `AddWord.tsx`, `ProposalReviewItem.tsx` = 0 hits — 141af4b
- [x] 2.2 `npm test`, `npm run lint`, `npx astro check` and `npm run build` pass — 141af4b
- [x] 2.3 `LessonGenerator.tsx` has no changes — 141af4b

#### Manual

- [x] 2.4 `/add` at desktop and 375 px: idle, filled (view/edit), corrected note, saved and saved-merged consistent with `/collection`
- [x] 2.5 Edit mode with an empty word: message in `destructive`, red fields, Save disabled
- [x] 2.6 `/generate` regression at desktop and 375 px: accepted card, rejected row, edit mode readable and consistent

### Phase 3: States, guard and rule

#### Automated

- [x] 3.1 `npm run check:ui-literals` passes and covers 14 files — 0d01382
- [x] 3.2 The guard fails on a temporary `text-red-300` in `ProposalReviewItem.tsx` (check, then revert) — 0d01382
- [x] 3.3 Staging only `CollectionCard.tsx` runs the guard in lint-staged — 0d01382
- [x] 3.4 `npm test`, `npm run lint`, `npx astro check` and `npm run build` pass — 0d01382
- [x] 3.5 `/dev/add-states` returns 404 in the production preview — 0d01382

#### Manual

- [x] 3.6 `/dev/add-states` at desktop and 375 px: every cell of the matrix shown or marked N/A with a reason
- [x] 3.7 Edit mode on a kitchen-sink card screenshotted with a visible focus ring on a field
- [x] 3.8 Final `/generate` screenshot with no regression compared with phase 2
