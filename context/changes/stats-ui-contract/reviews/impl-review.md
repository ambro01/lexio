<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Stats UI contract

- **Plan**: context/changes/stats-ui-contract/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-12
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 1 observation

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | PASS    |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

## Evidence summary

- All 7 planned files are MATCH. StatsView helpers are unchanged from `1ff9c72`, including the one-decimal verdict. The sink fixtures produce the claimed values: 85,7% / 50% / 75,0% reached / partial "—" / empty / null.
- Cosmetic deviations only: a `space-y-4` wrapper on the empty state (`StatsView.astro:71`) and suffixed sink labels ("Na granicy (75,0%)", "Częściowe dane (brak ostatnich 30 dni)").
- Nothing outside scope changed: no `src/lib`, middleware, `global.css`, `ui/` or tests.
- `/stats` is still in `PROTECTED_ROUTES`. The sink uses the sibling 404 guard and renders an empty body in prod. There is no `set:html`. The read boundary is unchanged.
- Re-run on 2026-12-12: `check:ui-literals` PASS (33 files); `eslint .`, `astro check` (0/0/0) and `npm test` exit 0. `npm run build` and the prod-preview 404 were not re-run here; they were recorded in 4a0d60a.

## Findings

### F1 — Empty-state copy dropped "i przejrzyj"

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/stats/StatsView.astro:72-76
- **Detail**: The old copy was "Brak danych — wygeneruj i przejrzyj pierwszą lekcję." The new copy is "Brak danych." with a CTA, "Wygeneruj pierwszą lekcję". The plan asked for exactly this text, so the implementation matches it. But stats only count after a lesson is reviewed, so the new copy drops a hint that matters. This is a defect in the plan, not drift.
- **Fix**: Change the muted sentence to "Brak danych — statystyki pojawią się po przejrzeniu pierwszej lekcji." and keep the CTA as it is.
- **Decision**: FIXED (Fix now; StatsView.astro:72 copy updated)
