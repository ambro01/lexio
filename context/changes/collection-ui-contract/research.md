---
date: 2026-12-06T22:43:49+01:00
researcher: Claude (Opus 5.5)
git_commit: 0b57b15aed1bdabd40d6c8f9c4937088b7e44194
branch: master
repository: lexio
topic: "UI audit of /collection against the dashboard design-system contract"
tags: [research, ui, design-tokens, collection, shadcn]
status: complete
last_updated: 2026-12-06
last_updated_by: Claude (Opus 5.5)
---

# Research: UI audit of `/collection` against the design-system contract

**Date**: 2026-12-06T22:43:49+01:00
**Researcher**: Claude (Opus 5.5)
**Git Commit**: 0b57b15
**Branch**: master
**Repository**: lexio

## Research Question

Audit `src/pages/collection.astro` and its island `src/components/collection/*` in both directions (source → view and view → source) against the contract that `dashboard-ui-contract` set up (AGENTS.md "UI contract"). Write 3–5 charges with file:line and user impact. Map the 7-state matrix and say what the guard and the kitchen sink need.

## Summary

The tokens and `Button` exist and are active (`class="dark"`, cosmic values in `.dark`). The collection view reads none of the role tokens: across the 5 view files the scan finds **50 hard-coded hits and 0 token classes**. `Button` is imported by 4 of the 5 files, but 9 of its 10 uses (counted in the Detailed Findings) override the token look through `className={actionClass}` (`shared.tsx:14`), and the 10th, Save, through `bg-purple-600` (`CollectionCard.tsx:240`). The form fields come from a shared `inputClass` that removes the focus outline (`focus:outline-none`, `shared.tsx:12`), so 6 controls have no visible keyboard focus: the word, translation, meanings, example and CEFR fields of every card, plus the tag input. One trap for the plan: `shared.tsx` (`inputClass`, `optionClass`, `actionClass`, `ErrorBox`, `Spinner`) is also imported by `src/components/review/ReviewSession.tsx:4`, so changing those helpers also changes `/review`.

Entry point: the middleware protects `/collection` (`middleware.ts:4`). The anonymous path and the direct link are already correct. The empty collection has a real empty state, and a failed SSR read has a full-page error with a reload link.

## Charges

| #   | Category                                                                  | Evidence (file:line)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | User impact                                                                                                                                                                                                                                                                                      | Fix direction                                                                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Missing tokens (page shell and card)                                      | `collection.astro:35-41`: `bg-cosmic` + card `border-white/10 bg-white/10 text-white` + gradient heading `from-blue-200 to-purple-200` + link `text-purple-300`. This is a copy of the dashboard shell from before its refactor; the dashboard now uses `bg-card text-card-foreground border-border` and `text-foreground` (`DashboardView.astro:30-31`). The full-page error at `:49` uses `border-red-500/30 bg-red-900/30 text-red-300`. Card text: `CollectionCard.tsx:38` (`text-blue-100/70` label), `:142` and `:263` (`text-white`), `:264-265` (`text-blue-100/70`), border `:140` (`border-white/10` / `border-red-400/60`), background `bg-white/5`.                                        | Collection and Panel look like two different apps. Changing a token value (e.g. `--primary`) doesn't reach this page, so the next theme change has to edit it by hand.                                                                                                                           | Shell → `bg-card text-card-foreground border-border`, heading `text-foreground`, back link `buttonVariants({ variant: "link" or "ghost" })`; card text `text-foreground` / `text-muted-foreground`; error `border-destructive text-destructive`.                                                                            |
| C2  | Missing shared component (Button overridden)                              | `shared.tsx:14` `actionClass = "border-white/20 bg-white/10 text-white hover:bg-white/20"` is passed as `className` to 9 `Button`s (`CollectionBrowser.tsx:117`, `CollectionCard.tsx:254,294,307,320`, `TagChips.tsx:143`, `shared.tsx:113` ErrorBox, and through ErrorBox at every error). The primary Save uses `className="bg-purple-600 text-white hover:bg-purple-500"` (`CollectionCard.tsx:240`) instead of the default variant (`bg-primary`). Through `cn()`/twMerge, the `bg-*`, `text-*` and `border-*` in `actionClass` win over the ones from `buttonVariants`.                                                                                                                           | Buttons look different from the Panel buttons, and Save is a different purple than `--primary`. `focus-visible:ring-ring` stays, but its contrast against `bg-white/10` hasn't been checked.                                                                                                     | Remove `actionClass` and the classes on Save; use `variant="outline"` / the default variant as they are, so the look comes from tokens.                                                                                                                                                                                     |
| C3  | Missing shared component (fields, badges, chips) + focus                  | `shared.tsx:12` `inputClass` (`border-white/20 bg-white/10 … focus:border-purple-400 focus:outline-none`) on 5 card fields (`CollectionCard.tsx:172,184,196,209,220`) and the tag input (`TagChips.tsx:141`); `optionClass = "bg-slate-900 text-white"` (`shared.tsx:13`). The CEFR / "Opanowane" badges are hand-built `span`s with `bg-purple-500/30` / `bg-green-500/30` (`CollectionCard.tsx:144,149`). The tag chip `bg-blue-500/20` (`TagChips.tsx:98`) and its remove `<button>` (`:101-112`) have no focus style, and the tap target is `p-0.5` around a `size-3` icon. `src/components/ui/` has only `button.tsx` and `LibBadge.astro`; there is no `input`, `textarea`, `select` or `badge`. | A keyboard user can't see which field has focus: the outline is removed, and the border only changes shade. The "×" on a tag is about 16 px, hard to hit on a phone, and shows no focus.                                                                                                         | `npx shadcn@latest add input textarea badge` (`select`: keep the native `<select>` with input classes, or use shadcn `native-select` if available; a decision for the plan). Tag remove → `Button variant="ghost" size="icon"`, or a chip built on `badge`.                                                                 |
| C4  | Missing tokens (states: error, notice, loading)                           | `ErrorBox` `shared.tsx:101` (`border-red-500/30 bg-red-900/30 text-red-300`); validation problem `CollectionCard.tsx:233` (`text-red-300`); notice `CollectionBrowser.tsx:69` (`text-amber-200`), and `global.css:44-75` has no warning token; `Spinner` `shared.tsx:87` (`border-white/30 border-t-white`).                                                                                                                                                                                                                                                                                                                                                                                           | Errors and the notice use their own shades instead of `destructive`, so they won't follow a theme change. Amber has no token at all, so the next view will invent its own.                                                                                                                       | `ErrorBox`/problem → `text-destructive` (+ `border-destructive/…`); Spinner → `border-current`/`border-muted-foreground border-t-foreground`; notice → `text-muted-foreground` with the `Info` icon, or a new `--warning` token (decision for the plan, written down next to `global.css`).                                 |
| C5  | Accidental architecture (shared helpers leak into `/review`, empty state) | `ReviewSession.tsx:4` imports `ErrorBox, Spinner, actionClass, inputClass, optionClass, requestJson` from `@/components/collection/shared`; the same strings are copied in `LessonGenerator.tsx:53`, `ProposalReviewItem.tsx:30,33`, `TooEasyGroup.tsx:23`, `AddWord.tsx:41`, `ProfileForm.tsx:18`. The empty state `CollectionBrowser.tsx:75-86` has two `text-purple-300` links with no focus style. The guard `scripts/check-ui-literals.mjs:7-11` covers only the 3 dashboard files.                                                                                                                                                                                                               | Fixing the "collection" helpers silently changes `/review` (in-scope, but it has to be checked). The empty state, the first screen a new user sees, ends in two small purple links instead of a clear CTA. Without the guard, the next agent will bring literals back into the collection files. | Keep `shared.tsx` as the place for the tokenised helpers and treat `/review` as an accepted side effect to screenshot; leave the copies in the other islands as deferred. Empty-state CTAs → `buttonVariants` (`Nowa lekcja` primary, `Dodaj słowo` outline/secondary). Add the 5 collection files to `FILES` in the guard. |

### Deferred

- **D1, copies of `inputClass`/`actionClass` in other islands** (`LessonGenerator.tsx:53`, `ProposalReviewItem.tsx:30,33`, `TooEasyGroup.tsx:23`, `AddWord.tsx:41`, `ProfileForm.tsx:18`). Reason: one view per change; each of those views gets its own change. Exception: `ReviewSession` changes along with this one, because it imports `shared.tsx` (C5).
- **D2, extracting a shared page shell** (the `bg-cosmic` + card + heading + "← Panel" pattern repeated across pages). Reason: same as dashboard D1 / its plan l.34; here the shell is just tokenised in place.
- **D3, `window.confirm` on delete** (`CollectionCard.tsx` in `remove()`, l.97-98). Native dialog, can't be styled. It works and is accessible, so changing it isn't needed for the contract.

## 7-state matrix (inputs for the plan)

| State         | Where in the view                                                                                                                                                                                 | Current state                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| default       | card list, page shell                                                                                                                                                                             | literals (C1)                                                                                  |
| hover         | Button hover from `actionClass` (`hover:bg-white/20`), links `hover:underline`                                                                                                                    | not token-driven (C2)                                                                          |
| focus-visible | Buttons: `buttonVariants` ring; fields: `focus:outline-none` (C3); tag ×, empty-state links: none                                                                                                 | missing on 6 field types (`input`×3 incl. tag, `textarea`×2, `select`×1) and 4 link/icon types |
| disabled      | `busy !== null` disables every control on a card (`CollectionCard.tsx:70`), the remove-tag `disabled:opacity-50`                                                                                  | present, to check after tokenising                                                             |
| error         | full-page (`collection.astro:48-56`), `ErrorBox` (card, tags, load more), validation `problem` + card border (`:140,233`)                                                                         | literals (C4)                                                                                  |
| empty         | `CollectionBrowser.tsx:75-86`                                                                                                                                                                     | real state, weak CTAs (C5)                                                                     |
| loading       | first page SSR, so no client loading; "Pokaż więcej" and per-card actions show `Spinner` in place of the icon (`CollectionBrowser.tsx:119`, `CollectionCard.tsx:242,309,322`, `TagChips.tsx:144`) | spinner on literals (C4); first load N/A (SSR)                                                 |

## Detailed Findings

### Source → view

- Tokens: `src/styles/global.css:44-75` (`.dark`, cosmic values, origin `dashboard-ui-contract/tokens.md` per comment l.43), including `--success` (l.60) and `--destructive` (l.59); no `--warning`. `bg-cosmic` is now a gradient from tokens (l.120-122), so it is not a literal.
- Components: `src/components/ui/button.tsx` (focus-visible ring l.8) and `LibBadge.astro`. `Button` is imported by `CollectionBrowser.tsx:3`, `CollectionCard.tsx:3`, `TagChips.tsx:3` and `shared.tsx:3`.
- Token class count (bg/text/border/ring + role): 0 in all 5 view files (pre-audit grep).
- Agent rules: `AGENTS.md:50-55` ("UI contract") forbids palette classes in views; `check:ui-literals` covers only the dashboard (`AGENTS.md:30`, `scripts/check-ui-literals.mjs:7-11`).

### View → source (50 hits)

- `collection.astro` 10 hits on l.36, 38, 41, 49, 53.
- `CollectionBrowser.tsx` 4 hits: l.69, 76, 79, 82.
- `CollectionCard.tsx` 16 hits: l.38, 140, 142, 144, 149, 233, 240, 263-265.
- `TagChips.tsx` 5 hits: l.98, 109.
- `shared.tsx` 15 hits: l.12-14, 87, 101.

`Button` + `actionClass` uses (9): `CollectionBrowser.tsx:117`; `CollectionCard.tsx:254, 294, 307, 320`; `TagChips.tsx:143`; `shared.tsx:113`. Plus 1 with its own classes (`CollectionCard.tsx:240`).

### Entry point and data

- `middleware.ts:4`: `/collection` is in `PROTECTED_ROUTES`, so an anonymous visitor is sent to sign-in (same as the dashboard, per `dashboard-ui-contract/research.md` Architecture Insights).
- `collection.astro:12-31`: no client, or a rejected `listFlashcards`, gives `page = null` and the alert block with "Odśwież stronę"; a `listTags` error gives `[]` (silent).
- Paging: `COLLECTION_PAGE_SIZE = 50` (`flashcards.service.ts:43`); a later page comes from `GET /api/flashcards?offset=` (`CollectionBrowser.tsx:38-43`).

### Visual gate and guard

- Kitchen-sink pattern: `src/pages/dev/dashboard-states.astro`, which answers 404 outside `import.meta.env.DEV` (l.11-14) and takes fixed props without Supabase. For collection: `/dev/collection-states` can render `CollectionBrowser` with fixed `initialPage` (empty, one page, `hasMore`) and `CollectionCard` in edit mode. Error, disabled and loading need either props or static class copies, as in `dashboard-states.astro:27`.
- No Playwright (per dashboard research), so manual screenshots at desktop + 375 px.

## Code References

- `src/pages/collection.astro:34-60`: page shell, full-page error
- `src/components/collection/shared.tsx:11-14, 86-121`: `inputClass`, `optionClass`, `actionClass`, `Spinner`, `ErrorBox`
- `src/components/collection/CollectionCard.tsx:35-44, 139-329`: Field, card, form, actions
- `src/components/collection/TagChips.tsx:91-151`: chips, remove, tag input
- `src/components/collection/CollectionBrowser.tsx:66-142`: notice, empty state, "Pokaż więcej"
- `src/components/review/ReviewSession.tsx:4`: second consumer of `shared.tsx`
- `src/components/dashboard/DashboardView.astro:27-31`: tokenised shell to copy
- `src/pages/dev/dashboard-states.astro:1-26`: kitchen sink pattern
- `scripts/check-ui-literals.mjs:7-11`: guard file list
- `src/styles/global.css:43-75, 120-122`: dark tokens, `bg-cosmic`

## Architecture Insights

- `shared.tsx` is effectively a mini design system for the islands (fields, actions, errors) built on literals. Tokenising it once is cheap, but it reaches `/review` too. That is the shortest path; a second copy for collection only would be a regression.
- The fields need a shadcn component (or a tokenised `inputClass` built from `border-input bg-transparent focus-visible:ring-ring`); without that, the focus-visible cell can't be green.

## Historical Context (from prior changes)

- `context/changes/dashboard-ui-contract/research.md` D1 listed `collection.astro` with 10 palette hits as deferred to its own change. Supported: the page still has 10 hits (l.36-53).
- `dashboard-ui-contract/plan.md:30,34`: other views and extracting the shell were out of scope; `:100` checked only that `/collection` "still renders dark and readable" after `class="dark"`. Supported as a non-goal; nobody tokenised the collection.

## Related Research

- `context/changes/dashboard-ui-contract/research.md`: contract, tokens, guard.

## Open Questions (for /10x-plan)

1. `--warning` token for the notice (`text-amber-200`) vs `text-muted-foreground`.
2. Native `<select>` with tokenised classes vs a shadcn component for CEFR.
3. Should `/review` (a consumer of `shared.tsx`) get screenshots in the gate of this change? Recommendation: yes, as a regression check, not a restyle.
