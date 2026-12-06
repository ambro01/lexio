<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Collection UI Contract

- **Plan**: context/changes/collection-ui-contract/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-06
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 1 warning, 5 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | WARNING |

Automated criteria re-run on 2026-12-06: `check:ui-literals` PASS (9 files), scan of the 3 ui files PASS, `actionClass` only in its definition, no diff in `src/components/review`, `global.css`, `components.json`, `package.json`, lint and `astro check` clean. All 15 changed files are in the plan; no unplanned files. Documented adaptations (imports on `@/lib/utils` / `@radix-ui/react-slot`, `ring-3`, badge `text-foreground`, per-field `aria-invalid`, `class:list`) keep the plan's intent.

## Findings

### F1 — Tag "×" focus ring is clipped by the Badge

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality (accessibility) / Success Criteria
- **Location**: src/components/collection/TagChips.tsx:99-111 (with src/components/ui/badge.tsx:7)
- **Detail**: The ghost `size-6` remove button sits in a `Badge` whose base class has `overflow-hidden`. Measured on /dev/collection-states: badge 26 px tall, button 24 px, 1 px gap above, 3 px gap to the right. The 3 px `focus-visible` ring (a box-shadow outside the button) is clipped top, bottom and right, and the ghost variant has no other focus cue. Progress 3.5 ("each has a visible ring") was ticked from computed style (the ring shadow exists), not from a visible ring, so that criterion is not really met for this control. The kitchen sink has no focus cell for the chip, so the gate could not catch it.
- **Fix**: Add `overflow-visible` to the chip Badge's `className` in TagChips.tsx, and add a focused-chip cell to /dev/collection-states.
- **Decision**: FIXED (overflow-visible on the chip Badge; new focus cell in the kitchen sink, ring verified visible)

### F2 — `inputClass` lacks the dark aria-invalid ring of `Input`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/collection/shared.tsx:12-13
- **Detail**: `Input`/`Textarea` have `dark:aria-invalid:ring-destructive/40`; `inputClass` (the native CEFR select, /review fields) stops at `aria-invalid:ring-destructive/20`, so an invalid select would look slightly fainter than an invalid Input in the always-dark app.
- **Fix**: Append `dark:aria-invalid:ring-destructive/40` to `inputClass`.
- **Decision**: FIXED (dark:aria-invalid:ring-destructive/40 added to inputClass)

### F3 — Tag input row heights do not line up

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/collection/TagChips.tsx:133-145
- **Detail**: `Input` is `h-9` while the "Dodaj" button is `size="sm"` (`h-8`), so the two controls in the same row differ by 4 px (visible in the /collection screenshots). The plan's risk list allowed small height shifts, but this one is in a single row.
- **Fix**: Drop `size="sm"` from the "Dodaj" button so it uses the default `h-9`.
- **Decision**: FIXED (size="sm" dropped; input and button both 36 px, verified)

### F4 — Duplicate datalist id on the kitchen sink

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/collection/CollectionBrowser.tsx:14, 135; src/pages/dev/collection-states.astro:109, 116
- **Detail**: Two `CollectionBrowser` islands each render `<datalist id="collection-tag-suggestions">`, which is invalid HTML on the dev page. No user impact (the empty island has no tag inputs; dev-only).
- **Fix**: Render the datalist only when `cards.length > 0`.
- **Decision**: FIXED (datalist rendered only when cards.length > 0; one datalist on the kitchen sink, verified)

### F5 — Other islands still copy the old palette helpers

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Scope Discipline (deferred work)
- **Location**: LessonGenerator.tsx:53,56; ProposalReviewItem.tsx:30-33; AddWord.tsx:41,44; ProfileForm.tsx:18; TooEasyGroup.tsx:23; PdfLessonInput.tsx:78; ReviewSession.tsx (own palette classes next to the shared helpers)
- **Detail**: Planned out of scope (D1), and /review was screenshot-gated in 2.4 and 4.7. But the new AGENTS.md rule ("import them instead of copying") is already broken by these files, and fields now look different on /collection than on /add and /generate.
- **Fix**: Open follow-up UI-contract changes (via `/10x-ui`) for /review, /add and /generate, in that order.
  - Strength: Keeps each view's change reviewable with its own kitchen sink, as the contract intends.
  - Tradeoff: The app looks mixed until they land.
  - Confidence: HIGH — the same pattern worked for dashboard and collection.
  - Blind spot: Haven't sized each view's charge count.
- **Decision**: QUEUED (follow-ups/review-fixes.md: /10x-ui changes for /review, /add, /generate, profile)

### F6 — Badge destructive variant: dark-only text colour

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality (accessibility)
- **Location**: src/components/ui/badge.tsx:14-15
- **Detail**: `text-white` was replaced with `text-foreground` to pass the scan. That is the same as before in dark mode, but gives dark text on red in light mode, and `text-foreground` on `bg-destructive/60` is borderline contrast (about 3–4:1). Unused today.
- **Fix**: Check the contrast before the first use of `variant="destructive"`; no change now.
- **Decision**: ACCEPTED (unused variant; check contrast before first use)
