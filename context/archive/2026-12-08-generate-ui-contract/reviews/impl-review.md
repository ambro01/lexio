<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Generate UI Contract

- **Plan**: context/changes/generate-ui-contract/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-08
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 5 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | WARNING |

Git scope `de8eb0a..HEAD` (1fa697e, bfe75e3, 8a81e7a, 9eaae19) touches exactly the files the plan lists; nothing unplanned, nothing missing. Automated criteria re-run: tests 342/342, greps clean, `ProposalReviewItem.tsx` unchanged, guard PASS on 20 files, lint and `astro check` 0 errors, build PASS at HEAD.

## Findings

### F1 — Review-card ids still collide when two drafts share a page

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: src/components/lesson/ProposalReviewItem.tsx:57; src/components/lesson/LessonGenerator.tsx:185
- **Detail**: `ProposalReviewItem` builds ids from the list index (`proposal-0-word`, `proposal-0-problem`, …). `/dev/generate-states` already renders `proposal-0..3` in section (d); if form (b) or (c) produces a draft, the page has duplicate ids and `htmlFor`/`aria-describedby` point at the wrong card. The comment at LessonGenerator.tsx:185 ("two generators on one page … do not share ids") over-promises: it covers only the form fields. Production `/generate` renders one list, so users are unaffected. The plan (D4) froze `ProposalReviewItem`.
- **Fix A ⭐ Recommended**: Narrow the comment to "form fields" and queue `useId` for `ProposalReviewItem` as a follow-up
  - Strength: Respects the plan's D4 boundary (no change to the shared card); the comment stops claiming more than it does.
  - Tradeoff: The sink can still show duplicate ids until the follow-up lands.
  - Confidence: HIGH — only dev pages can render two review lists today.
  - Blind spot: /add-states would hit the same clash if it ever rendered two lists.
- **Fix B**: Give `ProposalReviewItem` an id prefix from `useId()` now
  - Strength: Removes the class of bug for both `/add` and `/generate`.
  - Tradeoff: Touches a shared, already-reviewed component outside this plan's scope; needs a regression check on `/add`.
  - Confidence: MED — small change, but outside agreed scope.
  - Blind spot: Whether any test or selector relies on `proposal-N-*` ids.
- **Decision**: FIXED (Fix A) — comment narrowed in LessonGenerator.tsx; useId for ProposalReviewItem queued in follow-ups/review-fixes.md

### F2 — Kitchen sink acts on the real session when signed in

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/dev/generate-states.astro:15-16
- **Detail**: The page comment says Generuj fails with 401 "without a session", but the Supabase cookie is sent to `/dev/*`. Signed in, Generuj spends real AI quota (observed during implementation) and "Akceptuj zestaw" in forms (b)/(c) would write flashcards to the signed-in user's collection. The resulting draft stays in localStorage under `dev-generate-states-b`/`-c` and replaces the form on every reload, hiding the default/empty cells of the gate. `/dev/add-states` has the same exposure.
- **Fix**: Extend the page comment: sign out before using it; Generuj/Akceptuj in (b)/(c) hit the real API when signed in; discard the draft to reset (b)/(c).
- **Decision**: FIXED — page comment warns to sign out and how to reset (b)/(c)

### F3 — Manual rows ticked from agent checks, some by proxy

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/generate-ui-contract/plan.md (Progress 1.4–1.7, 2.5–2.8, 3.6–3.8)
- **Detail**: All manual rows were ticked during a goal run from the agent's own browser checks, not by a person. 1.4 used a stubbed 503 instead of an unset `OPENROUTER_API_KEY`; the textarea focus ring (1.6/2.8) was confirmed by computed `--tw-ring-shadow`, not visually (background tab froze the transition); 3.8 took no fresh `/add` screenshot (its files are unchanged); 2.5 covered generating/done states through the kitchen sink rather than live `/generate`.
- **Fix**: Do one human pass on `/generate` and `/dev/generate-states` (keyboard focus ring on the textarea, a quick `/add` look) before archiving.
- **Decision**: ACCEPTED — user does a quick human pass on /generate, /dev/generate-states and /add before archiving

### F4 — Skipped-notice text in the sink is not the product copy

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/dev/GenerateDraftStates.tsx:126-139
- **Detail**: The sink hard-codes "Pominięto 3 słowa, które już znasz."; the app renders `skippedNotice(skipped, remaining)` from `src/lib/ai/known-words.ts`, so the gate shows a string users never see.
- **Fix**: Render `skippedNotice(3, items.length)` instead of the literal.
- **Decision**: FIXED — sink renders skippedNotice(3, items.length)

### F5 — "Blocking" draft-bar sample depends on live draft state

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/dev/GenerateDraftStates.tsx (second `DraftHeader`)
- **Detail**: The plan asks for three fixed variants (acceptable, blocking hint, saving). The blocking one passes `canAccept(draft)`, so once "the house" is fixed in the sink, the blocking state disappears from the gate.
- **Fix**: Pass `acceptable={false}` and simplify its caption.
- **Decision**: FIXED — blocking variant uses a fixed acceptable={false}

### F6 — Dead `useId` on the hidden PDF file input

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/lesson/PdfLessonInput.tsx:93, 209
- **Detail**: The file input is `aria-hidden`, `tabIndex={-1}` and referenced by no label or aria attribute; the old fixed id was dead too, and the plan asked to move it to `useId`, so this follows the plan but keeps a dead id behind a hook.
- **Fix**: Drop the `id` and the `useId` call (and the plan line is satisfied trivially: no fixed id remains).
- **Decision**: FIXED — dead id and useId removed from the hidden file input

### F7 — `React.ReactNode` via the global namespace

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/dev/GenerateDraftStates.tsx:31
- **Detail**: Only use of the global `React.` namespace in `src`; siblings import `type ReactNode` from "react".
- **Fix**: `import { useState, type ReactNode } from "react"` and use `ReactNode`.
- **Decision**: FIXED — imports type ReactNode from "react"

### F8 — `nextTabIndex` with `count <= 0`

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/utils.ts:22-34
- **Detail**: Returns `NaN` (arrows) or `-1` (End) for `count === 0`. Unreachable today (`SOURCES.length === 2`), but the helper is now the documented rule for every tablist (AGENTS.md).
- **Fix**: Return `null` when `count <= 0`, plus one test.
- **Decision**: FIXED — returns null when count <= 0; test added
