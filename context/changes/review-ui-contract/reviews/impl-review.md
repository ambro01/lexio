<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Review UI contract

- **Plan**: context/changes/review-ui-contract/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-12
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 4 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |

All findings are observations; the WARNING verdicts reflect only those observations, so the overall verdict is APPROVED.

## Evidence

- The diff (133b992, 17c5c48) touches exactly the plan's files. No planned file is missing. Nothing under `src/components/ui` or `src/styles` changed, and no tooling files are in the phase commits.
- Harmless extras: the exported `ReviewMode`/`ReviewBusy` types, a private `Notice` helper and a `logFailure` helper in `review.astro`.
- `npm run check:ui-literals`: PASS, 30 files. `grep -rn "actionClass\|primaryClass" src` and `grep 'id="review-'` both find nothing.
- `npm run lint` is clean, `npx astro check` reports 0 errors / 0 warnings, and `npm test` passes 346/346.
- `npm run build` was **not** re-run in this review because an `astro dev` server was listening on :4321, and building would break its Vite cache. Progress records it as passing at 133b992 and 17c5c48.
- Safety: `/review` is still in `PROTECTED_ROUTES`. `/dev/review-states` uses the `import.meta.env.DEV` guard (404 + empty body), holds static data only, and has no client directives. There is no XSS path.
- Behaviour: comparing `ReviewSession` line by line with 200e1c6 shows no lost behaviour (request flow, `inFlight`/`mounted` refs, 404/409 skip notices, `busy` locking, ARIA). Retry is now gated by `canRetry`, as planned.
- Manual items 1.4–1.8 and 2.5–2.7 are ticked. Their evidence (screenshots, runtime checks) is not in the diff, so this review did not re-run them.

## Findings

### F1 — Minor drifts from the plan's contract

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/pages/dev/review-states.astro:10-11, src/components/review/ReviewSession.tsx:536
- **Detail**: There are three small drifts, none with a visual effect:
  - The sink renders every cell without `client:load`. The plan said "`client:load` where interactive". This was a deliberate choice, documented at L10-11, but the sibling sinks hydrate.
  - "Pokaż" uses `min-h-11 w-full` instead of the planned `min-h-11 sm:w-full`. It renders the same.
  - In cell (p) the caption comes after the frame; in every other cell it comes first.
- **Fix**: Add a short addendum to plan.md recording the SSR-only sink decision. Leave the code as it is.
- **Decision**: FIXED (addendum added to plan.md)

### F2 — Optional-read failure rule not written down

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/review/ReviewSession.tsx:311-318, AGENTS.md (UI contract)
- **Detail**: A failed tag read shows an in-island `ErrorBox` with a reload retry. `/profile` and `/collection` instead use `LoadError.astro`, which blocks the page. This is correct for an optional read (general mode still works), but AGENTS.md only describes the required-read rule. The next view could pick either pattern.
- **Fix**: Add one line to AGENTS.md "UI contract": when an optional SSR read fails, pass `null` and show an in-island `ErrorBox` with a reload retry. Use `LoadError` only for required reads.
- **Decision**: FIXED (sentence appended to the AGENTS.md "Shared card" bullet)

### F3 — Notice is not announced to screen readers

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/review/ReviewSession.tsx:408-415
- **Detail**: `Notice` ("Ta karta została już oceniona…" and the 404 skip message) has no `role="status"`. In the session the progress update partly covers it, but on the summary screen it is silent. This behaviour predates the change.
- **Fix**: Add `role="status"` to the `Notice` wrapper.
- **Decision**: FIXED (`role="status"` on `Notice`, icon `aria-hidden`)

### F4 — 401 mid-session now has no action

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/review/ReviewSession.tsx:166,567
- **Detail**: With the `canRetry` gate, a 401 (expired session) during rating shows only the message. The plan intends this, and a retry could not succeed anyway. But the user's only way out is "← Dashboard", which then redirects to sign-in. The same gap exists in every view that uses `ErrorBox`.
- **Fix**: Accept for now and open a follow-up change that makes `ErrorBox` (shared, every view) show a sign-in link for 401.
  - Strength: Fixes all views at once. Keeps this change within its "no new ui component" scope.
  - Tradeoff: Users with an expired session take one extra click until the follow-up lands.
  - Confidence: MED — 401 mid-session should be rare given the session lifetime.
  - Blind spot: Session expiry length and refresh behaviour were not checked.
- **Decision**: ACCEPTED here; follow-up queued in `follow-ups/review-fixes.md`
