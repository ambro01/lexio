---
date: 2026-12-08T20:40:31+01:00
researcher: Claude (Opus 5.5)
git_commit: 0d2a1a7706b4451486233974c7495023d06bd193
branch: master
repository: lexio
topic: "UI-contract audit of the /add view (Dodaj słowo)"
tags: [research, ui, design-tokens, add-word, AddWord, ProposalReviewItem, check-ui-literals]
status: complete
last_updated: 2026-12-08
last_updated_by: Claude (Opus 5.5)
---

# Research: UI-contract audit of the /add view (Dodaj słowo)

**Date**: 2026-12-08T20:40:31+01:00
**Researcher**: Claude (Opus 5.5)
**Git Commit**: 0d2a1a7706b4451486233974c7495023d06bd193
**Branch**: master
**Repository**: lexio

## Research Question

Two-way audit of `/add` (`src/pages/add.astro`, `src/components/manual/AddWord.tsx`, and the card it renders, `src/components/lesson/ProposalReviewItem.tsx`) against the existing UI contract (`AGENTS.md` "UI contract": tokens in `src/styles/global.css`, components in `src/components/ui`, on-token island helpers in `src/components/collection/shared.tsx`). Output: 3–5 charges with file:line and user impact, a scope decision for `ProposalReviewItem` (shared with `/generate`), and the 7-state matrix baseline.

## Summary

The contract variant is **existing design system**: tokens, `Button`/`Input`/`Textarea`/`Badge`, the tokenised `shared.tsx` helpers and a CI guard all exist and are already applied to `/dashboard` and `/collection`. `/add` reads none of it. In the 3 view files the hard-coded-value scan finds **64 hits (6 + 25 + 33)** and **0 role-token classes** (bg/text/border/ring + role name, counted on 2026-12-08). All **11** `<Button>` uses in `AddWord.tsx` (5) and `ProposalReviewItem.tsx` (6) pass a `className` with palette classes that override the variant look. `AddWord.tsx` re-declares `inputClass`, `Spinner`, `ErrorBox` and a `postJson` that duplicates `requestJson` from `shared.tsx`, so the fixes that `collection-ui-contract` made there (visible focus ring, destructive token, current-colour spinner) do not reach `/add`. Neither the CI guard nor the pre-commit hook covers `/add`, and there is no kitchen sink for its states. One behavioural defect sits next to the styling: when AI fill is not configured (HTTP 503), the error box offers "Spróbuj ponownie", which cannot succeed.

Five charges follow (C1–C5). Recommended scope: `add.astro` + `AddWord.tsx` + `ProposalReviewItem.tsx`, with `/generate` as an accepted, screenshotted side effect of the shared card — the same pattern `collection-ui-contract` used for `/review`.

## Charges

| #   | Category                                                                | Evidence (file:line)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | User impact                                                                                                                                                                                                                                                               | Fix direction                                                                                                                                                                                                                                                                                                                                             |
| --- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Missing tokens (page shell)                                             | `add.astro:21` glass card `border-white/10 bg-white/10 text-white backdrop-blur-xl`; `add.astro:23` heading gradient `from-blue-200 to-purple-200 bg-clip-text text-transparent`; `add.astro:26` link `text-purple-300 hover:underline`. `/collection` already has the tokenised shell: `bg-card text-card-foreground border-border` card, `text-foreground` heading, `buttonVariants({ variant: "ghost", size: "sm" })` link (`collection.astro:36-40`).                                                                                                                                                                                                       | Moving Dashboard → Collection → Add, the card, heading and back link change look; the back link is a small purple text link with no token focus style.                                                                                                                    | Copy the `collection.astro` shell: role classes on the card and heading, `buttonVariants` ghost on "← Dashboard".                                                                                                                                                                                                                                         |
| C2  | Missing tokens (island text and actions)                                | `AddWord.tsx:43` `primaryClass` `bg-purple-600 … hover:bg-purple-500` and `:44` `outlineClass` `border-white/20 bg-white/10 text-white hover:bg-white/20` are passed to all 5 `Button`s (`:125-131`, `:255`, `:314-318`, `:396-402`, `:407`); labels `text-blue-100/80` (`:277`, `:296`, `:373`); status/notes `text-blue-100/80` (`:325`), `text-blue-100/70` (`:414`); saved state `text-white` + `text-amber-300` (`:245-246`) and `text-white` + `text-green-300` (`:250-251`).                                                                                                                                                                             | The main actions (Uzupełnij, Zapisz) are a different purple than `--primary` on dashboard/collection; the "saved" success is a palette green instead of `--success`, so a token change won't reach this screen.                                                           | Drop `primaryClass`/`outlineClass`; use the default and `outline` variants as they are. Labels/notes → `text-muted-foreground`, saved heading → `text-foreground`, check icon → `text-success`, merged-info icon → a role token (e.g. `text-primary` or `text-muted-foreground`; pick in plan).                                                           |
| C3  | Missing shared component (copied helpers, native fields)                | `AddWord.tsx:41-42` local `inputClass` with `focus:border-purple-400 focus:outline-none`; `:104-106` local `Spinner` (`border-white/30 border-t-white`); `:108-139` local `ErrorBox` (`border-red-500/30 bg-red-900/30 text-red-300`, retry with `outlineClass`); `:36` + `:46-77` local `ApiResult`/`postJson`, the POST-only twin of `requestJson` (`shared.tsx:7`, `:24-59`). Native `<input>`/`<textarea>` at `:280`, `:299`, `:376` instead of `Input`/`Textarea` (`src/components/ui`). The tokenised originals: `shared.tsx:12-13` `inputClass` (ring focus), `:90-92` `Spinner` (`border-current`), `:94-118` `ErrorBox` (`destructive` roles).         | The three form fields have **no focus ring**: focus only recolours a 1px border to purple, which is easy to miss with the keyboard. Errors are a palette red unrelated to `--destructive`. Any future fix in `shared.tsx` skips `/add`.                                   | Import `ErrorBox`, `Spinner`, `requestJson` (`"POST"`) and `ApiResult` from `shared.tsx`; replace the 3 native fields with `Input`/`Textarea` (the `datalist` works through `list=` on `Input`). Delete the local copies.                                                                                                                                 |
| C4  | Missing tokens + duplicate primitive in the card (`ProposalReviewItem`) | `ProposalReviewItem.tsx:30-31` and `:33` copies of `inputClass`/`actionClass` (D1/F5 of `collection-ui-contract`); `:35-37` a local `Badge` that shadows `src/components/ui/badge.tsx`; palette badges `:97` (`bg-purple-500/30`), `:98` (`bg-blue-500/30`), `:99` (`bg-amber-500/30`), `:70`; card `:94` `bg-white/5` with `border-red-400/60` on problem; text `:96`, `:157` `text-white`, `:42`, `:101`, `:159`, `:167` `text-blue-100/*`; problem `:172` `text-red-300`; "Gotowe" `:188` `bg-purple-600`; `actionClass` on 5 `Button`s (`:79`, `:199`, `:215`, `:232`, `:245`). 4 native fields (`:106`, `:118`, `:130`, `:142`) with `focus:outline-none`. | After "Uzupełnij" this card is the largest part of `/add`; its edit fields have no focus ring, and the validation problem is shown with a red border + palette red text, not linked to the field.                                                                         | Same contract as `CollectionCard` (`collection-ui-contract` plan Phase 3): `bg-card border-border`, `Input`/`Textarea`, `Badge` from `ui` (`secondary`/`outline`; edited/in-collection on role tokens), `text-destructive` problem with `aria-invalid` + `aria-describedby`, default/`outline` buttons without class overrides. **Scope decision below.** |
| C5  | Accidental architecture (guard, kitchen sink, dead retry)               | Guard: `scripts/check-ui-literals.mjs:7-17` `FILES` lists dashboard + collection only, no `/add` file. Pre-commit: `package.json:74-76` runs the guard only when staged files match dashboard paths — collection files are not in that glob either. No `/dev/add-states` (`src/pages/dev/` holds `collection-states.astro`, `dashboard-states.astro`). Dead retry: `AddWord.tsx:186-189` marks every non-409 failure as `retry: true`; `word-fill.ts:81` answers 503 `not_configured` ("Uzupełnianie AI nie jest skonfigurowane.") and `:45` 401, both shown with "Spróbuj ponownie" (`AddWord.tsx:337-343`).                                                   | The `AGENTS.md` rule "forbidden in views" is not enforced for `/add`, so the next agent can bring literals back unnoticed; on commit even collection edits skip the hook. Without OpenRouter configured, the user gets a retry button that fails the same way every time. | Add the `/add` files and the new kitchen sink to `FILES`; widen the lint-staged glob to the same file list (or to all guarded files). Add `/dev/add-states`. Retry only for statuses that can recover (network `null`, 502, 504 — exact set to decide in plan); 503/401/400 get the message without the button.                                           |

### Deferred

- **D1 — Other `/generate` islands** (`LessonGenerator.tsx:53/56`, `PdfLessonInput.tsx:78`, `TooEasyGroup.tsx:23`) and `ProfileForm.tsx:18`, as listed in `context/archive/2026-12-06-collection-ui-contract/follow-ups/review-fixes.md` (F5). Reason: one view per change; `/generate` and `/profile` get their own `/10x-ui` changes.
- **D2 — Shared page shell.** The shell (cosmic background + card + heading + back link) is repeated per page (noted in `dashboard-ui-contract` research). Extracting a layout component touches every page. Reason: out of the one-view scope; C1 only aligns `/add` with `collection.astro`.
- **D3 — `/review` and `actionClass`.** `shared.tsx:16-18` keeps `actionClass = ""` for `ReviewSession`. Not touched here (F5 orders `/review` first; it is still open).

### Scope decision: `ProposalReviewItem`

`ProposalReviewItem` is imported by exactly two files: `AddWord.tsx:4` and `LessonGenerator.tsx:6` (render at `:304`); found by grep over `src/**/*.tsx|*.astro`. Options:

1. **In scope (recommended).** C4 is fixed here; `/generate`'s review list changes as an accepted side effect and is screenshotted in the same phase. Precedent: `collection-ui-contract` changed `shared.tsx` and accepted `/review` as a side effect (its C5). Without it, `/add` after a fill still shows ~33 literals and 4 fields without focus, so the view can't pass its own guard.
2. **Deferred to the `/generate` change** (as F5 grouped it). `/add` passes its guard only if `ProposalReviewItem.tsx` stays out of `FILES`, and the focus/error states of the card remain uncovered in the matrix.

Product choice for `/10x-plan`; research recommends option 1.

## 7-state matrix — baseline

| State         | Current                                                                                                                                                                               | Verdict                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| default       | palette classes only, 0 role tokens (3 files)                                                                                                                                         | fails (C1, C2, C4)                                 |
| hover         | `hover:bg-purple-500` / `hover:bg-white/20` on buttons (`AddWord.tsx:43-44`), `hover:underline` on back link (`add.astro:26`)                                                         | not token-driven (C2)                              |
| focus-visible | buttons keep `focus-visible:ring-ring/50` from `buttonVariants`, but the overrides change their background; 3 form fields + 4 card fields: `focus:outline-none`, border recolour only | fails on fields (C3, C4)                           |
| disabled      | fields `disabled={busy}` with no disabled style in the local `inputClass` (`AddWord.tsx:42`); buttons get `disabled:opacity-50` from variants                                         | partly (fields look enabled while busy)            |
| error         | local red `ErrorBox` (`AddWord.tsx:118-120`), card problem `text-red-300` (`ProposalReviewItem.tsx:172`), retry on 503                                                                | fails (C3, C4, C5)                                 |
| empty         | N/A as "no data" — the view is a form; the closest equivalent is the idle form before the first fill and no tag suggestions (`add.astro:9-16` falls back to `[]`)                     | to show in kitchen sink as "idle / no suggestions" |
| loading       | "Uzupełniam…" spinner + status (`AddWord.tsx:324-329`), Save spinner (`:404`); local `Spinner` in white                                                                               | exists, not on tokens (C3)                         |

Extra view states to render in the kitchen sink: filled card (view mode, edit mode, corrected-word note, `inCollection` card that blocks save), saved, saved-merged.

## Detailed Findings

### Source → views

- Token source `src/styles/global.css`: values in `:root` and `.dark` (`.dark` comment points to the dashboard change's `tokens.md`), published by `@theme inline`; roles available include `primary`, `muted-foreground`, `card`, `border`, `input`, `ring`, `destructive`, `success`. No new token is needed for C1–C4 (role set checked against the classes listed in Charges).
- `src/components/ui`: `badge.tsx`, `button.tsx`, `input.tsx`, `textarea.tsx`, `LibBadge.astro`. `/add` imports only `Button` (`AddWord.tsx:3`, `ProposalReviewItem.tsx:3`); `Input`, `Textarea`, `Badge` are imported 0 times in the 3 view files.
- `shared.tsx` exports used by `/collection` and `/review`; imported 0 times by the 3 view files.

### View → source

Per-file scan (10x-ui regex, run 2026-12-08): `add.astro` 6 hits / 3 lines, `AddWord.tsx` 25 / 14, `ProposalReviewItem.tsx` 33 / 17. Role-token classes: 0 in each. Every literal maps to a role in the Charges table; none needs a new token.

### Entry point

`/add` is in `PROTECTED_ROUTES` (`src/middleware.ts:4`), so a logged-out visitor is redirected to `/auth/signin`. Without a Supabase client the page renders with no tag suggestions (`add.astro:10-16`). Reached from the dashboard (`DashboardView.astro:21`, `:53`). No entry-point charge.

## Code References

- `src/pages/add.astro:20-31` — page shell with palette classes
- `src/components/manual/AddWord.tsx:36-77` — local `ApiResult` / `postJson`
- `src/components/manual/AddWord.tsx:41-44` — local `inputClass`, `primaryClass`, `outlineClass`
- `src/components/manual/AddWord.tsx:104-139` — local `Spinner`, `ErrorBox`
- `src/components/manual/AddWord.tsx:186-189` — retry flag for every non-409 failure
- `src/components/lesson/ProposalReviewItem.tsx:30-37` — local `inputClass`, `actionClass`, `Badge`
- `src/components/collection/shared.tsx:7-59, 90-118` — tokenised `ApiResult`, `inputClass`, `requestJson`, `Spinner`, `ErrorBox`
- `src/pages/collection.astro:35-41` — tokenised page shell to copy
- `src/pages/api/ai/word-fill.ts:45, 81, 88, 123, 135` — 401, 503, 409, 504, 502 answers
- `scripts/check-ui-literals.mjs:7-17` — guarded file list
- `package.json:74-76` — lint-staged guard glob (dashboard only)

## Architecture Insights

- The contract has three layers and `/add` skips all of them: tokens (`global.css`), primitives (`src/components/ui`), island helpers (`shared.tsx`). The helpers file is named after the collection but is the de-facto island kit; its header comment (`shared.tsx:1`) still says "same patterns as AddWord".
- `cn()` uses tailwind-merge, so a `className` with `bg-*`/`text-*`/`border-*` silently wins over the `Button` variant. The class override, not the variant, is why buttons drift.

## Historical Context (from prior changes)

- `context/archive/2026-12-06-dashboard-ui-contract/research.md` D1: listed `add` among views deferred to their own change. Supported: `/add` is unchanged since.
- `context/archive/2026-12-06-collection-ui-contract/research.md` D1 and `follow-ups/review-fixes.md` F5: list `AddWord.tsx` lines 41, 44 and `ProposalReviewItem.tsx` 30-33 as copies to migrate; F5 groups `ProposalReviewItem` with `/generate` and orders `/review → /add → /generate → profile`. Partly superseded: line numbers still match; the grouping of `ProposalReviewItem` is revisited above because `/add` renders it. `/review` (first in F5 order) has not been done yet; this change does not depend on it.
- `collection-ui-contract` plan Phase 3 contract for `CollectionCard` (card roles, `Input`/`Textarea`, `Badge`, `aria-invalid` + `aria-describedby`, no class overrides) is the template for C4. Its note on ring width (`focus-visible:ring-3` instead of `ring-[3px]` in guarded files) applies to any class string written in `/add` files.

## Related Research

- `context/archive/2026-12-06-dashboard-ui-contract/research.md`
- `context/archive/2026-12-06-collection-ui-contract/research.md`

## Open Questions

- `ProposalReviewItem` scope (option 1 vs 2 above) — product decision for the plan.
- Exact retry set for C5 (which statuses keep "Spróbuj ponownie").
- Token for the merged-info icon (`AddWord.tsx:246`): `text-primary` vs `text-muted-foreground`.
