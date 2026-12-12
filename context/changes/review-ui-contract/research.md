---
date: 2026-12-12T21:34:13+01:00
researcher: Claude (Opus 5.5)
git_commit: 200e1c6
branch: master
repository: lexio
topic: "Review UI contract — audit of `/review` (review.astro → ReviewSession.tsx) against the existing design-system contract"
tags: [research, codebase, ui-contract, review, ReviewSession, tokens]
status: complete
last_updated: 2026-12-12
last_updated_by: Claude (Opus 5.5)
---

# Research: Review UI contract

**Date**: 2026-12-12T21:34:13+01:00
**Researcher**: Claude (Opus 5.5)
**Git Commit**: 200e1c6 (uncommitted: this change folder, `.claude/launch.json`)
**Branch**: master
**Repository**: lexio

## Research Question

From `change.md` (opened by `/10x-ui src/pages/review.astro`):

- confirm or correct the five candidate charges C1–C5 for `/review`;
- check the hard-coded-value baseline;
- set out the facts the plan needs: the token for every literal, shared components and helpers, the 7-state matrix, the tag-read data path, the guard and the AGENTS.md rule;
- list the open decisions.

Scope: one view (`src/pages/review.astro`, `src/components/review/ReviewSession.tsx`) and the shared files it reads. Researched locally (single view, two files); no sub-agents.

## Summary

All five charges hold. Two corrections to `change.md`:

**Correction 1 (count):** the baseline measured with the guard's regex (`scripts/check-ui-literals.mjs:36-42`) on 2026-12-12 is:

- `review.astro`: **6 matches on 3 lines** (`change.md` gave lines only).
- `ReviewSession.tsx`: **43 matches on 36 lines**.
- Helper text `text-blue-100/xx` occurs **16** times in `ReviewSession.tsx`, not 15; `text-white` occurs on 10 lines.

**Correction 2 (C4 framing):** the tag list is not a required read, so the `/collection`/`/profile` pattern (`LoadError` instead of the island) does not fit as-is. The general session works without tags (`review.astro:8-9`), and `/collection` also falls back to `[]` for tags silently (`collection.astro:28-31`). What makes `/review` different is the **copy**: with `tags = []` the view tells the user "Nie masz jeszcze tagów. Dodaj je w Kolekcji." (`ReviewSession.tsx:239-241`), a false statement when the read failed. The fix is to distinguish "failed" from "none" in the tag-mode UI, not to block the page.

The charges in short:

- **C1 (tokens, page frame):** glass card, gradient `<h1>`, palette back link (`review.astro:29,31,34`). The cleaned sibling `/profile` uses `bg-card text-card-foreground border-border`, `text-foreground` and `buttonVariants({ variant: "ghost", size: "sm" })` (`profile.astro:32-35`).
- **C2 (tokens, island):** `primaryClass` overrides `Button` colours (`ReviewSession.tsx:41`, used at `:267,321,401`); the selected mode is purple palette (`:200`); state colours are palette: error `text-red-300` (`:264`), success `text-green-300`/`text-emerald-200/80` (`:304,411`), notices `amber-*` (`:281,307,348`); helper text and values use `text-blue-100/xx` (16×) and `text-white` (10 lines). Every role needed exists in `global.css`, **except a warning role** (see Detailed Findings).
- **C3 (shared component):** CEFR and "nowa" pills are hand-built (`:358,363`) while `Badge` exists (`ui/badge.tsx`) and is used for CEFR elsewhere (`CollectionCard.tsx:146`, `ProposalReviewItem.tsx:95`). The flashcard surface is a raw `div` with `border-white/10 bg-white/5` (`:354`). `actionClass` is an empty string kept only for this file (`shared.tsx:16-18`), passed at `:42,198,387`.
- **C4 (architecture, tag read):** a failed `listTags` becomes `[]` with one log line (`review.astro:13-23`); the island cannot tell "no tags" from "read failed" and shows the "no tags yet" hint and a disabled select (`ReviewSession.tsx:221,228-241`).
- **C5 (architecture, contract coverage):** `/review` is absent from guard `FILES` (`check-ui-literals.mjs:7-35`), from the lint-staged guard glob (`package.json:74`) and from the AGENTS.md kitchen-sink list (`AGENTS.md:56`); `AGENTS.md:55` states `actionClass` "is legacy for `/review` only". There is no `/dev/review-states` (`src/pages/dev/` holds 6 `*-states.astro`, none for review).

## Charges

| #   | Charge                                                                                  | Verdict                                                     | Anchors                                                                                         |
| --- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| C1  | Missing tokens: page frame (glass card, gradient heading, palette back link)            | Confirmed (6 guard matches / 3 lines)                       | `review.astro:29,31,34`; precedent `profile.astro:32-35`                                        |
| C2  | Missing tokens: `primaryClass`, selected mode, state colours, helper text               | Confirmed (43 guard matches / 36 lines); no warning token   | `ReviewSession.tsx:41,200,264,281,304,307,348,411` + 16× `text-blue-100/xx`; `global.css:44-78` |
| C3  | Missing shared component: hand-built pills, raw card surface, legacy `actionClass`      | Confirmed                                                   | `ReviewSession.tsx:42,198,354,358,363,387`; `badge.tsx:6-24`; `shared.tsx:16-18`                |
| C4  | Failed tag read shown as "no tags yet"                                                  | Confirmed; framing corrected (tags optional, copy is wrong) | `review.astro:8-23`; `ReviewSession.tsx:221,228-241`; `flashcards.service.ts:295-300`           |
| C5  | No guard entry, no lint-staged entry, no kitchen sink; AGENTS.md rule exempts `/review` | Confirmed                                                   | `check-ui-literals.mjs:7-35`; `package.json:74`; `AGENTS.md:55-56`                              |

User impact, one line each:

- C1: from the dashboard the user lands on a page with a different card, heading and link style than every other signed-in page.
- C2: the start and "Pokaż" buttons, errors and confirmations use colours that do not follow `--primary`/`--destructive`/`--success`, so a token change skips `/review`.
- C3: CEFR level looks different here than in the collection; the flashcard surface does not follow `--muted`/`--border`.
- C4: a user who has tags is told they have none and sent to the Collection, when the read only failed.
- C5: nothing stops the next agent from adding palette classes to `/review`, and the rule text invites it.

## Detailed Findings

### View structure

- `review.astro` (41 lines): frame `bg-cosmic min-h-screen p-4` (`:28`), one `max-w-xl` card (`:29`), header with `<h1>` and back link (`:30-37`), island `ReviewSession tags={tags} client:load` (`:38`). Same frame as `profile.astro:31-32`.
- `ReviewSession.tsx` (448 lines) is one default-exported component with a `Screen` union `start | empty | session` (`:36`) and four render branches:
  - **start** form (`:168-275`): mode toggle (`:179-212`, two `Button variant="outline"` with `aria-pressed`), tag `<select>` in tag mode (`:214-243`), limit `<input type="number">` (`:245-265`), submit (`:267-270`), `ErrorBox` on start failure (`:272`).
  - **empty** (`:277-295`): `role="status"` heading with `Info` icon, mode-specific copy, "Zacznij od nowa".
  - **summary** when `isFinished(session)` (`:299-331`): heading, optional notice, `<dl>` of five counts, restart + dashboard link.
  - **session** (`:341-447`): progress (`:343-345`), optional notice (`:347-352`), flashcard (`:354-374`), rating buttons when revealed (`:376-393`) or "Pokaż" (`:394-404`), mastered button or "Opanowana" label (`:408-428`), "Zapisuję ocenę…" (`:429-434`), `ErrorBox` with retry (`:437-445`).
- Fixed element ids: `review-tag` (`:216,219`), `review-limit` (`:246,250`). They would collide if the start form rendered twice on one sink page.
- The limit error (`:264`) is not linked to the input by `aria-describedby`; the input carries `aria-invalid` (`:261`), which `inputClass` styles (`shared.tsx:13`).

### Token mapping (literal → existing role)

Tokens in `src/styles/global.css`: `.dark` values `:44-78`, published by `@theme inline` `:80-118`. The app runs dark (`AGENTS.md:52`).

| Literal (anchor)                                                                               | Role available                                                                                                      | Precedent                                                                             |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| card `border-white/10 bg-white/10 text-white backdrop-blur-xl` (`review.astro:29`)             | `bg-card text-card-foreground border-border` (`--card` `:47`, `--border` `:62`)                                     | `profile.astro:32`                                                                    |
| `<h1>` gradient `from-blue-200 to-purple-200` (`review.astro:31`)                              | `text-foreground`                                                                                                   | `profile.astro:34`                                                                    |
| back link `text-purple-300` (`review.astro:34`)                                                | `buttonVariants({ variant: "ghost", size: "sm" })`                                                                  | `profile.astro:35`; rule `AGENTS.md:53`                                               |
| `primaryClass` `bg-purple-600 text-white hover:bg-purple-500` (`:41`)                          | `Button` default variant (`bg-primary text-primary-foreground hover:bg-primary/90`, `button.tsx:12`)                | ban on colour overrides: `context/archive/2026-12-08-add-word-ui-contract/plan.md:27` |
| selected mode `border-purple-400 bg-purple-600/40` (`:200`)                                    | variant switch (`default` when selected, `outline` otherwise) or `border-primary bg-primary/20`                     | open question 2                                                                       |
| labels/helper `text-blue-100/60…/80` (16×)                                                     | `text-muted-foreground` (`--muted-foreground` `:56`)                                                                | `CollectionBrowser.tsx:69`                                                            |
| values/headings `text-white` (10 lines)                                                        | `text-foreground` (or inherited from `text-card-foreground`)                                                        | `profile.astro:34`                                                                    |
| limit error `text-red-300` (`:264`)                                                            | `text-destructive` (`:59`)                                                                                          | `ErrorBox`, `shared.tsx:105`                                                          |
| success `text-green-300` (`:304`), `text-emerald-200/80` (`:411`)                              | `text-success` (`:60`)                                                                                              | `CollectionCard.tsx:147` (`bg-success text-success-foreground` badge)                 |
| notices `text-amber-200` (`:307,348`), icon `text-amber-300` (`:281`)                          | **no warning role**; repo practice is `text-muted-foreground` text with the icon carrying emphasis (`text-primary`) | `PdfLessonInput.tsx:79-86`, `CollectionBrowser.tsx:69-72`, `AddWord.tsx:69`           |
| flashcard `border-white/10 bg-white/5` (`:354`)                                                | `border-border bg-muted` (nested surface inside a `bg-card` card)                                                   | `DashboardView.astro:37`, `TooEasyGroup.tsx:45`                                       |
| pills `bg-purple-500/30 … text-purple-100` (`:358`), `bg-blue-500/30 … text-blue-100` (`:363`) | `Badge variant="secondary"` / `variant="outline"`                                                                   | `CollectionCard.tsx:146`, `ProposalReviewItem.tsx:95-96`                              |

Note on `--card`: under `.dark` it is translucent (`oklch(1 0 0 / 10%)`, `global.css:47`), the same value the glass card hard-codes; switching to `bg-card` keeps the look without `backdrop-blur-xl` (not used by `/profile`).

### Shared helpers already in use

From `src/components/collection/shared.tsx`, imported at `ReviewSession.tsx:4`:

- `inputClass` (`:12-13`) — on tokens, with `focus-visible:ring-3 focus-visible:ring-ring/50`; used on the tag select (`:226`) and the limit input (`:262`).
- `optionClass` (`:15`) — `bg-popover text-popover-foreground`; used at `:229,234`.
- `requestJson` (`:24-59`) — used for all three requests (`:111,135,136-141`).
- `Spinner` (`:90-92`), `ErrorBox` (`:94-118`) — on tokens; the session `ErrorBox` already passes `onRetry` and `retryDisabled` (`:438-444`).
- `actionClass` (`:16-18`) — `""`; its comment says "Remove when /review gets its own UI-contract change." `ReviewSession.tsx` is its only importer (grep of `src/**/*.{tsx,astro}`).

Retry: the session `ErrorBox` offers retry for every non-404/409 failure (`:164-165`, `:437-445`), without `canRetry(status)` (`src/lib/utils.ts:14-16`), which `AGENTS.md:59` asks of island requests. The start `ErrorBox` (`:272`) has no retry. Both are behaviour, listed as open question 5.

### Tag read data path (C4)

- `listTags` throws on a store error (`flashcards.service.ts:295-300`).
- `review.astro:11-24`: when `createClient` returns a client, a thrown error is logged as `{event: "review_page_failed", reason}` and replaced by `[]`. When there is no client, `tags` stays `[]` with no log. Middleware lists `/review` as protected (`src/middleware.ts:4`); the no-client branch is behind it (inference from the profile research, not re-tested).
- Island: `tagId` starts as `tags[0]?.id ?? ""` (`:72`); in tag mode `canStart` needs `tagId !== ""` (`:94`), so with `[]` the start button is disabled, the select shows "brak tagów" disabled (`:221,228-232`), and the hint says the user has no tags (`:239-241`).
- General mode is unaffected by a failed tag read (`:110`, payload without `tagId`).
- Precedent for an optional read: `/collection` silently maps a failed tag read to `[]` (`collection.astro:28-31`) — but there tags feed autocomplete suggestions and no copy claims the user has none.

### 7-state matrix (what the view can show today)

| State         | Where it occurs now                                                                                                                                                | Note for the plan                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| default       | start form (`:168-275`); session card before reveal (`:354-365`, `:394-404`) and after (`:367-393`); summary (`:299-331`)                                          | several screens; sink shows each                                  |
| hover         | `Button` variants; native select/input have no hover style                                                                                                         | static class on the sink, as in `profile-states.astro:24-26`      |
| focus-visible | `Button` base ring (`button.tsx:8`); `inputClass` ring (`shared.tsx:13`); `primaryClass` does not remove the ring                                                  | ring is `--ring` (`global.css:64`); keep after removing overrides |
| disabled      | whole start form while starting (`:193,222,257,267`); rating/mastered/"Pokaż" while busy (`:383,397,419`)                                                          | —                                                                 |
| error         | invalid limit (`:264`); start failure `ErrorBox` (`:272`); rate/mastered failure `ErrorBox` with retry (`:437-445`); tag read failure — no distinct state yet (C4) | four error states                                                 |
| empty         | empty queue screen, general vs tag copy (`:277-295`); no tags at all (`:239-241`)                                                                                  | "no tags" and "tags failed" must differ                           |
| loading       | spinner in "Zacznij" (`:268`), in "Opanowane" (`:425`), "Zapisuję ocenę…" (`:429-434`); no page loading (SSR)                                                      | page loading N/A, as on dashboard and profile                     |

Also non-matrix states: notice after a 404/409 skip (`:347-352`, `:307`), "Opanowana" label for mastered cards in tag sessions (`:409-414`), "nowa"/CEFR badges.

All screens except start are internal state reached only through API calls, so the sink cannot render them from props today. Precedent: export sub-components or add a dev wrapper island, no test-only props (`context/archive/2026-12-08-add-word-ui-contract/plan.md:28`); `/dev/profile-states` imports `ProfileForm` and an exported `SaveStatus` (`profile-states.astro:3`).

### Guard and rule wiring (precedent)

- Append `src/pages/review.astro`, `src/components/review/ReviewSession.tsx` (and any extracted review components, the dev page and dev wrapper) to `FILES` (`check-ui-literals.mjs:7-35`) and update the header comment (`:1`).
- Add the same paths to the single lint-staged brace glob (`package.json:74`), not a second key.
- `AGENTS.md`: drop "`actionClass` is legacy for `/review` only" (`:55`), add `/dev/review-states` and `/review` to the kitchen-sink and guard sentence (`:56`); keep the edit above the managed-block marker (`:66`).
- Remove `actionClass` from `shared.tsx:16-18` once `ReviewSession.tsx` no longer imports it.
- Kitchen-sink 404 guard: `const enabled = import.meta.env.DEV; if (!enabled) Astro.response.status = 404;` (`profile-states.astro:15-18`).

## Code References

- `src/pages/review.astro:8-24` - optional tag read, silent `[]` fallback with log
- `src/pages/review.astro:28-38` - glass card, gradient heading, palette back link, island mount
- `src/components/review/ReviewSession.tsx:41-42` - `primaryClass`, `wideActionClass`
- `src/components/review/ReviewSession.tsx:168-275` - start form (mode toggle `:187-201`, tag select `:214-243`, limit `:245-265`)
- `src/components/review/ReviewSession.tsx:277-295` - empty queue screen
- `src/components/review/ReviewSession.tsx:299-331` - summary
- `src/components/review/ReviewSession.tsx:341-447` - session card, ratings, mastered, error
- `src/components/collection/shared.tsx:12-18,90-118` - `inputClass`, `optionClass`, legacy `actionClass`, `Spinner`, `ErrorBox`
- `src/components/ui/badge.tsx:6-24`, `src/components/ui/button.tsx:7-33` - variants
- `src/styles/global.css:44-78,80-118` - `.dark` values and `@theme inline`
- `src/lib/services/flashcards.service.ts:295-300` - `listTags` throws
- `src/pages/profile.astro:31-35` - cleaned frame precedent
- `scripts/check-ui-literals.mjs:7-42` - guard `FILES` and regex
- `package.json:74` - lint-staged guard glob
- `AGENTS.md:50-59` - UI contract block

## Architecture Insights

- `/review` is the last signed-in view in the guard-less set this repo has been cleaning: the six archived `*-ui-contract` changes covered landing, dashboard, collection, add, generate and profile (`check-ui-literals.mjs:1`). `/stats` is also outside `FILES` (not in scope here).
- No new token or component is required, with one exception to decide: a **warning** role. The repo so far has avoided one (`PdfLessonInput.tsx:79`), using muted text plus an icon.
- `ReviewSession.tsx` is a single 448-line component; making its internal screens renderable for a sink is the main structural work, and the precedent is to export pieces rather than add props.
- Queue logic is already separated into `src/lib/review/session.ts` (imports `:6-24`), so splitting render pieces does not touch FSRS or API code.

## Historical Context (from prior changes)

- `context/archive/2026-12-06-collection-ui-contract/plan.md:25,34,94` - kept `actionClass` exported as `""` only because `ReviewSession.tsx` imports it; deferred `/review` (D1). Supported: `shared.tsx:16-18` still says so.
- `context/archive/2026-12-06-collection-ui-contract/plan.md:5,21` - `/review` was only regression-screenshotted after `shared.tsx` was tokenised. Supported: `inputClass`/`optionClass`/`Spinner`/`ErrorBox` on `/review` are on tokens; the rest of the view is not.
- `context/archive/2026-12-08-add-word-ui-contract/plan.md:27-28` - no `bg-*`/`text-*` in a `Button` `className`; exported sub-component or dev wrapper instead of test-only props. Applies to `primaryClass` and the sink.
- `context/archive/2026-12-12-profile-ui-contract/research.md` - impl-review lessons: duplicate ids when an island renders twice on a sink (use `useId()`), focus ring clipped by `overflow-hidden`, tooling files kept out of phase commits (`context/foundation/lessons.md`).

## Related Research

- `context/archive/2026-12-12-profile-ui-contract/research.md`
- `context/archive/2026-12-06-collection-ui-contract/research.md`
- `context/archive/2026-12-08-add-word-ui-contract/research.md`

## Open Questions (decisions for /10x-plan)

1. **Notice colour (C2).** Follow repo practice — `text-muted-foreground` with an `Info` icon in `text-primary` — or add a `--warning` token (new token in `:root`/`.dark` + `@theme inline`)? Precedent favours no new token.
2. **Selected mode toggle.** Switch the `Button` variant (`default` when `aria-pressed`, `outline` otherwise) or keep `outline` with `border-primary bg-primary/20`? The variant switch uses no class overrides.
3. **Tag read failure (C4).** Pass a `tagsFailed` flag (or `tags: Tag[] | null`) from `review.astro` and show, in tag mode only, an error with a reload link instead of "Nie masz jeszcze tagów"; general mode stays usable. Alternatively hide the tag mode when the read failed.
4. **Sink rendering.** Which pieces to export from `ReviewSession.tsx` (e.g. start form, flashcard, summary, empty screen) vs a dev wrapper; ids `review-tag`/`review-limit` move to `useId()` if the start form renders more than once.
5. **Retry rule.** Gate the session `ErrorBox` retry on `canRetry(status)` (`AGENTS.md:59`)? Behaviour change; could be deferred with a reason.
6. **Small a11y.** Link the limit error to the input with `aria-describedby` (`:261-264`).

Not checked:

- `src/lib/review/session.ts` and the review API handlers beyond the anchors above;
- unit tests touching review (none found under `src` by grep for `ReviewSession`);
- runtime behaviour: no build, dev server or browser run; answers come from source.
