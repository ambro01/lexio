# Review UI contract Implementation Plan

## Overview

This plan moves `/review` (`src/pages/review.astro` and `src/components/review/ReviewSession.tsx`) onto the existing design-system contract. That means:

- role tokens;
- `ui/` components (`Button` variants, `Badge`) and `buttonVariants`;
- the token-based island helpers in `shared.tsx`.

It also stops the view from telling a user who has tags that they have none. Today a failed tag read shows "Nie masz jeszcze tagów". It applies the `canRetry` rule to the session errors. Finally, it gives `/review` the same coverage as the six cleaned views: a dev-only states page, the literal guard and the AGENTS.md rule. That closes the last "legacy for `/review` only" exemption (`actionClass`).

## Current State Analysis

See `research.md`. In short:

- **Hard-coded values:** the guard's regex finds 6 matches on 3 lines in `review.astro` (`:29,31,34`) and 43 matches on 36 lines in `ReviewSession.tsx`. The view uses 0 role-token classes.
- **Button overrides:** `primaryClass` (`ReviewSession.tsx:41`) puts colours on `Button` (`:267,321,401`). The selected mode adds purple classes to an outline `Button` (`:200`). `actionClass`, an empty string, is still imported only here (`shared.tsx:16-18`; used at `:42,198,387`).
- **State colours from the palette:** error `text-red-300` (`:264`), success `text-green-300`/`text-emerald-200/80` (`:304,411`), notices `amber-*` (`:281,307,348`), helper text `text-blue-100/xx` (16×), values `text-white` (10 lines).
- **Hand-built surfaces:** the CEFR and "nowa" pills (`:358,363`) are built by hand although `Badge` is used for CEFR elsewhere. The flashcard is a raw `border-white/10 bg-white/5` div (`:354`).
- **False "no tags" copy:** `review.astro:12-23` turns a failed `listTags` into `[]`. The no-client branch also gives `[]`, with no log. In tag mode the island then says "Nie masz jeszcze tagów. Dodaj je w Kolekcji." (`:239-241`).
- **Retry rule:** the session `ErrorBox` offers retry for every non-404/409 failure (`:164-165`, `:437-445`) without `canRetry(status)` (`AGENTS.md:59`).
- **No contract coverage:** there is no `/dev/review-states`, and `/review` is absent from guard `FILES` (`check-ui-literals.mjs:7-35`, 27 files), the lint-staged glob (`package.json:74`) and `AGENTS.md:55-56`.

## Desired End State

**On a normal load, `/review` looks like the sibling cleaned pages:**

- a `bg-card` card, a `text-foreground` heading and a ghost back link;
- the mode toggle uses only `Button` variants: `default` when selected, `outline` otherwise;
- the start, restart and "Pokaż" buttons are the default `Button` variant;
- CEFR and "nowa" are `Badge`s;
- the flashcard is a `bg-muted border-border` surface;
- labels and helper text use `text-muted-foreground`, values use `text-foreground`;
- the limit error uses `text-destructive`;
- the "Koniec powtórki" check and the "Opanowana" label use `text-success`;
- the skip notices and the empty-queue `Info` icon use `text-muted-foreground` text with the icon in `text-primary`.

**When the tag read fails, or there is no Supabase client:**

- the page logs one `{event: "review_page_failed", reason}` line;
- general mode works exactly as today;
- in tag mode the island shows an error ("Nie udało się wczytać tagów.") with a button that reloads the page, in place of the select and the "no tags" hint, and "Zacznij" is disabled;
- a user who really has no tags still sees "Nie masz jeszcze tagów. Dodaj je w Kolekcji."

**The session `ErrorBox`** offers "Spróbuj ponownie" only when `canRetry(status)`.

**`/dev/review-states` (dev only, 404 elsewhere)** shows every cell of the state matrix. The guard covers the review files (30 files), and AGENTS.md lists the new page with no `/review` exemption left.

How to check it:

- `npm run check:ui-literals` passes over 30 files;
- the screenshots in the manual steps;
- the tag-read failure check in 1.8.

### Key Discoveries:

- Every literal maps to an existing role. The research's token table is the mapping (`research.md` "Token mapping"). No new token is added: a warning role was considered and rejected in favour of muted text plus an icon in `text-primary`, as in `PdfLessonInput.tsx:79-86` and `CollectionBrowser.tsx:69-72`.
- Under `.dark`, `--card` is translucent (`global.css:47`), the same value the glass card hard-codes. Dropping `backdrop-blur-xl` matches `/profile` (`profile.astro:32`).
- tailwind-merge lets a `Button` `className` override the variant's colours, so only layout classes may go there (`context/archive/2026-12-08-add-word-ui-contract/plan.md:27`).
- CEFR precedent: `Badge variant="secondary"` (`CollectionCard.tsx:146`, `ProposalReviewItem.tsx:95`). An outline badge for a secondary label: `ProposalReviewItem.tsx:96`.
- The tag list is optional. General mode needs no tags (`review.astro:8-9`), so `LoadError` (which blocks the page) is the wrong pattern. Only tag mode reacts.
- The sink must not get test-only props. Expose internal screens through exported sub-components (`add-word-ui-contract/plan.md:28`; precedent `SaveStatus` in `ProfileForm.tsx`). Fixed ids collide when a form renders twice, so use `useId()`.
- The guard flags `ring-[3px]`. Use `focus-visible:ring-3` in guarded files.

## What We're NOT Doing

- No new token (no `--warning`), no new `ui/` component, no `shadcn init`, no palette change.
- No change to queue logic (`src/lib/review/session.ts`), the review API, FSRS or request payloads.
- No retry button on the start `ErrorBox`. It stays without retry, as today, because "Zacznij" repeats the request anyway.
- No `/stats` cleanup: it is also outside the guard, but it is another view and another change.
- No browser test suite. Visual gates are screenshots, as in the earlier `*-ui-contract` changes.
- No test-only props on `ReviewSession`.

## Implementation Approach

Two phases, matching `profile-ui-contract`:

- **Phase 1** retokenises the real view and fixes the behaviour: tag-read truthfulness, `canRetry`, `aria-describedby`. After it, `/review` looks and behaves right and `actionClass` is gone.
- **Phase 2** splits the island's render branches into exported presentational components that only draw. That lets the dev page render every screen from fixed props. Then it wires the guard, lint-staged and AGENTS.md.

`ReviewSession` keeps all state and requests, and becomes the router between the four screens.

## Phase 1: View on tokens and truthful tags

### Overview

`/review` renders on role tokens, `Button` variants and `Badge`. A failed tag read is shown as a failure, and session retry follows `canRetry`.

### Changes Required:

#### 1. Page frame and tag read

**File**: `src/pages/review.astro`

**Intent**:

- Replace the glass card, gradient heading and palette back link with the sibling frame.
- Pass the island a value that tells "read failed" apart from "no tags".

**Contract**:

- `tags: Tag[] | null`.
- No client → `null`, with the same log line (reason `"no client"`).
- A `listTags` rejection keeps the existing `{event: "review_page_failed", reason}` log and yields `null` instead of `[]`.
- The card is `bg-card text-card-foreground border-border rounded-2xl border` (keep `mx-auto my-8 w-full max-w-xl p-4 sm:p-8`, drop `backdrop-blur-xl`).
- The `<h1>` is `text-foreground text-2xl font-bold`.
- The back link uses `buttonVariants({ variant: "ghost", size: "sm" })`, as `profile.astro:35`.
- Update the frontmatter comment: `null` means "could not read", and only tag mode reacts to it.

#### 2. Island on tokens

**File**: `src/components/review/ReviewSession.tsx`

**Intent**: Remove every palette class and every `Button` colour override, so the view follows the tokens.

**Contract**:

- Delete `primaryClass` and `wideActionClass`, and drop the `actionClass` import.
- Primary buttons ("Zacznij", "Zacznij od nowa" in the summary, "Pokaż") are the default variant, with layout classes only (`w-full sm:w-auto`, and `min-h-11 sm:w-full` for "Pokaż").
- Outline buttons keep `variant="outline"` with layout classes only.
- Mode toggle: `variant={mode === value ? "default" : "outline"}`, keep `aria-pressed`, `className="w-full"`.
- Legends, labels, helper text, progress, `<dt>`, the rating hints and "Zapisuję ocenę…" use `text-muted-foreground`.
- Headings, `<dd>`, the word and the translation use `text-foreground`.
- The limit error uses `text-destructive`.
- The summary check icon and the "Opanowana" label use `text-success`.
- Notices (`:307`, `:347-352`) are `text-muted-foreground` with an `Info` icon in `text-primary`; the summary notice gets the icon too. The empty-queue `Info` icon is `text-primary`.
- The flashcard surface is `border-border bg-muted rounded-xl border p-5 text-center`.
- CEFR: `<Badge variant="secondary">`. "nowa": `<Badge variant="outline">`.

#### 3. Truthful tag mode

**File**: `src/components/review/ReviewSession.tsx`

**Intent**: When the tag read failed, tag mode says so and offers a reload, instead of claiming the user has no tags.

**Contract**:

- `Props.tags: Tag[] | null`. Initial `tagId` is `tags?.[0]?.id ?? ""`.
- In tag mode:
  - `tags === null` → render `<ErrorBox message="Nie udało się wczytać tagów." onRetry={() => window.location.reload()} />` in place of the select and the hint;
  - `tags.length === 0` → today's disabled select and the "Nie masz jeszcze tagów" hint;
  - otherwise → the select.
- `canStart` already requires `tagId !== ""`, so "Zacznij" is disabled in both no-tag cases.
- General mode is unchanged.

#### 4. Retry rule and limit error link

**File**: `src/components/review/ReviewSession.tsx`

**Intent**: Offer retry only for failures that can succeed when repeated (`AGENTS.md:59`), and tie the limit error to its input for screen readers.

**Contract**:

- `failed` carries `{ message, status: number | null, action }` (from `result.status`).
- The session `ErrorBox` gets `onRetry` only when `canRetry(failed.status)`, and keeps `retryDisabled={busy !== null}`.
- The limit error `<p>` gets an id. The input gets `aria-describedby` pointing at it while `limit === null`.

#### 5. Remove the legacy helper

**File**: `src/components/collection/shared.tsx`

**Intent**: `actionClass` existed only for `/review`. Delete it now that it has no importer.

**Contract**: Remove the `actionClass` export and its comment (`:16-18`). A grep for `actionClass` in `src` returns nothing.

### Success Criteria:

#### Automated Verification:

- The guard's regex finds 0 matches in `src/pages/review.astro` and `src/components/review/ReviewSession.tsx`.
- `grep -rn "actionClass\|primaryClass" src` returns nothing.
- `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass.

#### Manual Verification:

- Screenshot of `/review` signed in, at desktop and 375 px: card, heading and back link match `/profile`; the selected mode is a solid primary button; there is no horizontal scroll.
- One full session (reveal, rate, mark mastered) reaches the summary: badges, flashcard surface, the success check and the counts look right.
- Keyboard Tab through the back link, the mode toggle, the select, the limit input and "Zacznij": a focus ring is fully visible on each.
- Invalid limit (e.g. `0`): the error is in the destructive colour, "Zacznij" is disabled, and a screen reader (or the accessibility tree) announces the error text as the input's description.
- Tag-read failure: with `listTags` forced to fail (temporarily throw in it), general mode works; tag mode shows "Nie udało się wczytać tagów." with a reload button and a disabled "Zacznij"; one `review_page_failed` log line appears. Revert the forced failure afterwards.

**Implementation Note**: After completing this phase and all automated verification passes, pause for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: States, guard and rule

### Overview

Every screen of `/review` can be rendered from fixed props on a dev-only page, and the contract is enforced and documented.

### Changes Required:

#### 1. Presentational screens

**File**: `src/components/review/ReviewSession.tsx`

**Intent**: Split the four render branches into exported components that only draw, so the sink can show each state without test-only props on `ReviewSession`. `ReviewSession` keeps all state, refs and requests.

**Contract**: These are named exports. Handlers are props, and there are no requests inside them.

- `StartForm({ tags, mode, tagId, limitValue, limitValid, starting, startError, onModeChange, onTagChange, onLimitChange, onSubmit })`:
  - renders the form from Phase 1, including the three tag-mode cases;
  - takes the select and input ids from `useId()` instead of `review-tag`/`review-limit`;
  - `canStart` is derived inside from the same props.
- `EmptyQueue({ mode, onRestart })`.
- `SessionSummary({ result, notice, onRestart })`, where `result` is the `summary(session)` shape.
- `SessionCard({ card, current, total, revealed, busy, notice, failed, onReveal, onRate, onMastered, onRetry })`:
  - `failed` is `{ message, status } | null`;
  - retry is shown when `onRetry` is passed and `canRetry(failed.status)`.
- `ReviewSession` renders these and passes its state. Its behaviour is identical to Phase 1.

#### 2. Kitchen sink

**File**: `src/pages/dev/review-states.astro` (new)

**Intent**: A visual gate for the 7-state matrix, built the way `profile-states.astro` is.

**Contract**:

- Outside dev, `Astro.response.status = 404` with an empty body (`profile-states.astro:15-18`).
- Uses role classes only.
- A labelled "Macierz stanów" list maps each of the 7 states to a cell.
- Each cell is a `bg-card` section with a `text-muted-foreground` caption. Handlers are a `noop`, and `client:load` is used where the component is interactive. The cells:
  - (a) start, general mode;
  - (b) start, tag mode with tags;
  - (c) start, tag mode with no tags;
  - (d) start, tag mode with a failed tag read;
  - (e) start, invalid limit;
  - (f) start in progress: disabled controls and a spinner in "Zacznij";
  - (g) start error;
  - (h) empty queue, general and tag copy;
  - (i) session card before reveal, with CEFR and "nowa" badges;
  - (j) after reveal, with meanings and an example;
  - (k) rating in progress ("Zapisuję ocenę…", disabled buttons);
  - (l) mastered card with the "Opanowana" label and a skip notice;
  - (m) session error with retry (status `null`) and without (status `400`);
  - (n) summary with a notice;
  - (o) hover and focus-visible: static classes on a default button, an outline button and the limit input, as `profile-states.astro:24-26`;
  - (p) the page frame: heading and ghost back link.
- Page loading is marked N/A: tags are read in SSR.
- (a)–(g) render `StartForm` several times on one page. `useId()` keeps their ids unique.

#### 3. Guard and lint-staged

**Files**: `scripts/check-ui-literals.mjs`, `package.json`

**Intent**: Put the review files under the same guard as the other cleaned views.

**Contract**:

- Append `src/pages/review.astro`, `src/components/review/ReviewSession.tsx` and `src/pages/dev/review-states.astro` to `FILES` (27 → 30), and add "review" to the header comment.
- Add the same three paths to the existing lint-staged brace glob (`package.json:74`). Do not add a second key.

#### 4. Rule text

**File**: `AGENTS.md`

**Intent**: Remove the `/review` exemption and name the new sink, above the managed-block marker.

**Contract**:

- `:55`: drop "; `actionClass` is legacy for `/review` only".
- `:56`: add `/dev/review-states` to the kitchen-sink list, and "review" to the views the guard covers.

### Success Criteria:

#### Automated Verification:

- `npm run check:ui-literals` passes and scans 30 files.
- `ReviewSession.tsx` contains no `id="review-` literal (grep).
- `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass.
- `/dev/review-states` is not in the production build output, or answers 404 there.

#### Manual Verification:

- Screenshot of `/dev/review-states` at desktop and 375 px: every matrix cell is present and labelled, and no focus ring is clipped.
- `/review` behaves exactly as at the end of Phase 1: one full session and a restart.
- AGENTS.md reads correctly above the managed-block marker, with no mention of `actionClass`.

**Implementation Note**: After completing this phase and all automated verification passes, pause for manual confirmation from the human that the manual testing was successful.

---

## Testing Strategy

### Unit Tests:

- No new unit tests. Queue logic (`session.ts`) is unchanged, and `canRetry` already exists in `src/lib/utils.ts`. Existing tests must stay green (`npm test`).

### Integration Tests:

- None. The guard (`check:ui-literals`) is the automated contract check.

### Manual Testing Steps:

1. Sign in, open `/review` from the dashboard, and run a general session to the summary.
2. Switch to "Według tagu", pick a tag and run a session that includes a mastered card.
3. Enter an invalid limit; check the error colour and its description link.
4. Force `listTags` to fail; check general mode works and tag mode shows the error with reload; revert.
5. Open `/dev/review-states` and compare each cell with the matrix list.

## Performance Considerations

None. Same requests and render work. Splitting the render branches into components adds no extra fetches.

## Migration Notes

None. There is no data change. The `tags` prop type changes from `Tag[]` to `Tag[] | null`, and `review.astro` is its only caller.

## References

- Related research: `context/changes/review-ui-contract/research.md`
- Precedent plan: `context/archive/2026-12-12-profile-ui-contract/plan.md`
- Sibling frame: `src/pages/profile.astro:31-35`
- Sink pattern: `src/pages/dev/profile-states.astro`
- Badge precedent: `src/components/collection/CollectionCard.tsx:146`, `src/components/lesson/ProposalReviewItem.tsx:95-96`
- Retry rule: `src/lib/utils.ts:14-16`, `AGENTS.md:59`

## Addendum (impl-review 2026-12-12)

- **Sink is SSR-only.** `/dev/review-states` renders every cell without `client:load`: the screens are presentational, the `noop` handlers never reach the browser, and static output is enough for the visual gate (see the comment at `review-states.astro:10-11`). This replaces "`client:load` where interactive" in Phase 2 item 2.
- **"Pokaż" layout.** It uses `min-h-11 w-full` rather than `min-h-11 sm:w-full`; both render full width at every size.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: View on tokens and truthful tags

#### Automated

- [x] 1.1 The guard's regex finds 0 matches in `src/pages/review.astro` and `src/components/review/ReviewSession.tsx` — 133b992
- [x] 1.2 `grep -rn "actionClass\|primaryClass" src` returns nothing — 133b992
- [x] 1.3 `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass — 133b992

#### Manual

- [x] 1.4 Screenshot of `/review` at desktop and 375 px matches `/profile` frame, selected mode solid primary, no horizontal scroll — 133b992
- [x] 1.5 One full session reaches the summary with correct badges, surface and success colour — 133b992
- [x] 1.6 Keyboard focus ring fully visible on back link, toggle, select, limit input and "Zacznij" — 133b992
- [x] 1.7 Invalid limit shows destructive error, disabled "Zacznij", error announced as the input's description — 133b992
- [x] 1.8 Forced `listTags` failure: general mode works, tag mode shows error with reload and disabled "Zacznij", one `review_page_failed` log line — 133b992

### Phase 2: States, guard and rule

#### Automated

- [x] 2.1 `npm run check:ui-literals` passes and scans 30 files — 17c5c48
- [x] 2.2 `ReviewSession.tsx` contains no `id="review-` literal — 17c5c48
- [x] 2.3 `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass — 17c5c48
- [x] 2.4 `/dev/review-states` is absent from the production build or answers 404 — 17c5c48

#### Manual

- [x] 2.5 Screenshot of `/dev/review-states` at desktop and 375 px: every matrix cell present and labelled, no clipped focus ring — 17c5c48
- [x] 2.6 `/review` behaves as at the end of Phase 1 — 17c5c48
- [x] 2.7 AGENTS.md reads correctly above the managed-block marker, no `actionClass` mention — 17c5c48
