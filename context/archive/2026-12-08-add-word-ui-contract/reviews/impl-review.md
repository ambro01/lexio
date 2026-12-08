<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Add Word UI Contract

- **Plan**: context/changes/add-word-ui-contract/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-08
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 2 warnings, 4 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | WARNING |

Automated checks were run during the review: `npm test` (335/335), `npm run lint`, `npx astro check` (0/0/0), `npm run build`, `npm run check:ui-literals` (PASS, 14 files). The guard fails on a temporary `text-red-300` in `ProposalReviewItem.tsx`, and the file was reverted afterwards. The `AddWord.tsx` grep for removed helpers is empty, and there is no diff in `LessonGenerator.tsx` or `src/pages/api`. Two checks were confirmed by inspection only: the lint-staged glob was matched against all 14 `FILES` with picomatch, and the 404 guard is identical to `collection-states.astro`. The preview was not started.

## Findings

### F1 — Every card field is marked invalid, whatever the problem

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/lesson/ProposalReviewItem.tsx:59 (spread at 106, 118, 130, 142)
- **Detail**: `invalidProps` (`aria-invalid` + `aria-describedby`) is spread onto all 4 fields whenever `problem` is set. `contentProblem` (`src/lib/review-draft.ts:137`) reports field-specific problems: an empty word or translation, or the meanings limits. The Example field is never checked but is still announced as invalid and gets a red border. A meanings problem also flags word and translation. The plan said "on the fields", which led to this literal reading, so the gap is partly in the plan.
- **Fix A ⭐ Recommended**: Compute invalidity per field: word and translation when either is empty, meanings for the meaning rules, never the example. Keep `aria-describedby` on every field.
  - Strength: Screen readers and the red ring point at the field that is actually wrong. Matches the precision of `CollectionCard`'s `invalidProps`.
  - Tradeoff: Needs a small field-to-problem mapping next to `contentProblem` (or a variant that returns which field is wrong).
  - Confidence: HIGH — the rules in `contentProblem` are few and clearly per field.
  - Blind spot: The server-side problem messages on `/generate` have not been checked against the same mapping.
- **Fix B**: Keep `aria-describedby` on all fields, but put `aria-invalid` only on word and translation, and only for the empty-word or empty-translation rule.
  - Strength: Smaller change, and it covers the case users actually hit.
  - Tradeoff: Meanings problems would not flag their field.
  - Confidence: MED — this is a simplification of A.
  - Blind spot: How often the meanings limits fire in practice.
- **Decision**: FIXED (Fix A) — `fieldProps(invalid)` in ProposalReviewItem.tsx: word/translation invalid when empty, meanings when both are filled (meanings rule), example never; `aria-describedby` on all fields while a problem is set.

### F2 — Duplicate IDs on /dev/add-states hide the "empty" state

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/dev/ProposalReviewStates.tsx:22; src/pages/dev/add-states.astro:105, 113
- **Detail**: Every kitchen-sink card gets `index={0}`, so all five cards share the `proposal-0-*` ids, including `-problem`. The two `AddWord` islands also duplicate `add-word`, `add-context`, `add-tag` and the `add-tag-suggestions` datalist. As a result, the second island (section c, `tagNames=[]`) is bound to the first island's suggestions, so the "empty / no suggestions" cell of the matrix is not really shown. Production is not affected: `/generate` passes a unique index and `/add` renders one island.
- **Fix**: Pass `index={i}` in `ProposalReviewStates`, and build the `AddWord` field and datalist ids from `useId()`.
- **Decision**: FIXED — `Case` gets `index={i}`; `AddWord` builds its field and datalist ids from `useId()`.

### F3 — Error messages say "Spróbuj ponownie." without a retry button

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/collection/shared.tsx:42 (shown by AddWord.tsx:262, 348)
- **Detail**: The generic `serverError` ("Błąd serwera (HTTP n). Spróbuj ponownie.") is used for non-JSON responses. Since `canRetry` landed, it also appears with no button for statuses such as edge 503/520/524 and 429. The plan ruled out copy changes, so the message was left as it was.
- **Fix**: Leave the copy as it is and record a follow-up to make the fallback neutral when `!canRetry(status)`. That change touches every island that uses `shared.tsx`.
  - Strength: Respects the "no copy changes" boundary of this change.
  - Tradeoff: A small inconsistency stays until the follow-up lands.
  - Confidence: HIGH — users can still press Uzupełnij or Zapisz again.
  - Blind spot: How often the edge returns non-JSON 5xx responses in production.
- **Decision**: FIXED (queued) — copy left unchanged; follow-up recorded in `follow-ups/review-fixes.md`.

### F4 — Invalid card lost its border highlight

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/lesson/ProposalReviewItem.tsx:88
- **Detail**: The old card switched to `border-red-400/60` when `problem` was set. The plan said "no red border", so an invalid card in view mode is now marked only by a small `text-xs` destructive line, which is easy to miss on a long `/generate` list. Saving is still blocked.
- **Fix**: `cn("border-border …", problem && "border-destructive/60")`, which is token-based and passes the guard.
- **Decision**: FIXED — `<li>` uses `border-destructive/60` when `problem` is set and `border-border` otherwise. A ternary is used instead of `cn`, matching the old card.

### F5 — /generate is half-migrated

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/pages/generate.astro:34 (renders ProposalReviewItem)
- **Detail**: The shared card is on tokens, but it sits inside `/generate`'s legacy glass shell (`bg-white/10 text-white`). This was expected by plan D1, and it works because `<html class="dark">` is set.
- **Fix**: No change here. Track `/generate` (and `/review` / `actionClass`) as the next UI-contract change.
- **Decision**: FIXED (queued) — follow-up recorded in `follow-ups/review-fixes.md`.

### F6 — All manual verification items are still pending

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md Progress 1.4–1.6, 2.4–2.6, 3.6–3.8
- **Detail**: None of the 9 manual items is ticked: the screenshots at desktop and 375 px, the 503 / network retry behaviour, and the focus rings. Nothing is falsely ticked. F2 affects 3.6, because the "empty" cell is not really shown.
- **Fix**: Run the manual checks (after F2) and tick them, or archive with them deferred.
- **Decision**: FIXED — all 9 manual items were checked in the browser pane on `astro dev` (local Supabase, signed in), after the F1, F2 and F4 fixes:
  - **1.4 / 1.5**: `fetch` was stubbed in the page to return a 503 (shows the message, no retry button) and to throw a network error (shows the message and a retry button). The server was not run without `OPENROUTER_API_KEY`.
  - **1.6**: The focus ring is visible on the word, context and tag fields. Tag suggestions were checked on `/dev/add-states` (datalist bound, 2 options); the test account has no tags.
  - **2.4**: A real fill and save of "wander" (in the local DB) shows the filled card, the loading state and the saved message at desktop and 375 px. The corrected note and the merged message were checked on the kitchen sink.
  - **2.5**: On the kitchen sink, only the word field is `aria-invalid`, the card has a destructive border and shows the message. Save is disabled via `saveBlock`.
  - **2.6 / 3.8**: `/generate` was tested with a real generation of 14 proposals, one rejected row and one card in edit mode, at desktop and 375 px, with no horizontal scroll.
  - **3.6 / 3.7**: All 7 matrix cells are shown, there are no duplicate ids, the table scrolls inside its card at 375 px, and the keyboard focus ring is visible in the edit card.
  - After the fixes: `npm test` (335), lint, `astro check` and build pass, and the guard passes on 14 files.
