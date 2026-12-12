<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Profile UI contract

- **Plan**: context/changes/profile-ui-contract/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-12
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 2 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | PASS    |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |

## Evidence

- Diff (03787bb, 006bdd6) touches exactly the plan's files: no unplanned or missing files.
- `npm run check:ui-literals`: PASS, 27 files. The grep for local `inputClass`/`optionClass`/`primaryClass`/`fetch(` in `ProfileForm.tsx` finds no matches.
- `npm run lint` is clean, `npm test` passes 346/346, `npx astro check` reports 0 errors and `npm run build` completes. In the prod bundle `profile-states` compiles to `enabled = false` / `status = 404`.
- Safety: `/profile` stays in `PROTECTED_ROUTES`. A failed read never mounts `ProfileForm`. The logged `reason` is `Profile read failed (<code>)`, with no PII. There is no XSS path, and double submit is blocked while saving.
- Manual items 1.4–1.7 and 2.6–2.7 are ticked. Their evidence is screenshots and runtime checks that are not in the diff, so this review did not re-run them.

## Findings

### F1 — `retryDisabled` not passed to ErrorBox

- **Severity**: 👀 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/profile/ProfileForm.tsx:23-40 (`SaveStatus`)
- **Detail**: The plan says the ErrorBox gets `retryDisabled` while saving. The implementation never passes it. It has no effect for users today: during saving the status is `saving`, so `SaveStatus` renders nothing. It would matter only if `SaveStatus` were kept mounted while a save runs.
- **Fix**: Either add a `retryDisabled` prop to `SaveStatus` and pass `saving` from the form, or record in the plan that the unmount makes it unnecessary.
- **Decision**: FIXED: `SaveStatus` now takes `retryDisabled`, and the form passes `saving`.

### F2 — ProfileLoadError duplicates the /collection alert

- **Severity**: 👀 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/profile/ProfileLoadError.astro:7-15 (vs src/pages/collection.astro:47-55)
- **Detail**: The markup is the same as the inline required-read alert in `collection.astro`, with only the text and href changed. AGENTS.md:59 now names this as a shared rule for `/collection` and `/profile`, so there are two copies of one pattern.
- **Fix**: Later, in a follow-up change, extract one parametrised `LoadError.astro` (`message`, `href`) and use it in both pages. Not needed for this change.
- **Decision**: FIXED: `ProfileLoadError.astro` moved to `src/components/LoadError.astro` with `message`/`href` props. It is now used by `/profile`, `/collection`, `/dev/profile-states` and `/dev/collection-states`. The guard `FILES` (still 27) and the lint-staged glob point at the new path, and AGENTS.md:59 names it. `/stats` keeps its own copy because it is not under the UI contract.

## Triage summary

- Fixed: F1, F2 (2)
- Post-fix checks: `check:ui-literals` passes on 27 files, lint passes, `astro check` reports 0 errors, tests pass 346/346 and the build completes. In dev, `/profile` (signed in), `/dev/profile-states` and `/dev/collection-states` render as before. The fixes are not committed.
