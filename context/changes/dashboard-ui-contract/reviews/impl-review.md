<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Dashboard UI Contract

- **Plan**: context/changes/dashboard-ui-contract/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-06
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 4 warnings, 3 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | WARNING |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |

Success Criteria notes: re-run during review — lint, `npm test` (326/326), `npx astro check` (0 errors), `check:ui-literals` (PASS), the /10x-ui scan (0 lines), no hex/rgb in `global.css`, CI step present. `npm run build` and smoke were not re-run because a dev server was running on :4321; both passed at the phase commits. Every Manual item is `[x]`; 4.6 was verified by running the pre-commit hook against a staged palette class.

## Findings

### F1 — Phase 1 commit carried tooling files

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: commit 765cc90
- **Detail**: `feat(dashboard-ui-contract): Token layer (p1)` includes `.claude/.10x-cli-manifest.json`, three `.claude/skills/**` files and `CLAUDE.md` (≈640 lines). This breaks the accepted lesson "Commituj aktualizacje narzędzi osobno od zmian funkcjonalnych" and the plan's Migration Notes. The phase 1 bootstrap staged them with the change folder.
- **Fix**: Leave master history as is (rewriting shared master is riskier than the noise) and note it here. For future changes, keep the bootstrap to `context/changes/<id>/` only.
- **Decision**: ACCEPTED — master history left as is (no rewrite); future phase-1 bootstraps stage only the change folder

### F2 — Signed-in `/` redirect lives in middleware, not `index.astro`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/middleware.ts:18-21
- **Detail**: Plan Phase 2 §3 says `index.astro` redirects when `Astro.locals.user` is set. Instead `index.astro` is unchanged and middleware redirects `pathname === "/" && locals.user` to `/dashboard`. Intent is met: exact-path match, no loop, null-client safe, and smoke covers both paths. The plan text no longer describes the code.
- **Fix**: Add a Phase 2 note under Progress recording that the redirect lives in `src/middleware.ts`.
- **Decision**: FIXED — note added under Phase 2 in plan.md Progress

### F3 — `class="dark"` dims outline buttons in other views

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/ui/button.tsx:16 (triggered by src/layouts/Layout.astro:14)
- **Detail**: The `outline` variant has `dark:bg-input/30 dark:hover:bg-input/50`. With `.dark` now active, `:is(.dark *)` gives those classes higher specificity (0,2,0) than the islands' `bg-white/10` / `hover:bg-white/20` (0,1,0). With `--input` = white at 20%, outline buttons in LessonGenerator, PdfLessonInput, CollectionBrowser, CollectionCard, collection/shared and TagChips now render at white ≈6% (hover ≈10%) instead of 10% (hover 20%). They are not broken, but they are dimmer. Manual check 1.6 passed, but nobody named this difference.
- **Fix A ⭐ Recommended**: Accept it and record it in `tokens.md` as a known side effect of the token switch.
  - Strength: Zero code risk. Manual check 1.6 already found these views readable. The plan scopes other views out (D1).
  - Tradeoff: Islands drift slightly from their previous look until they are migrated to tokens.
  - Confidence: HIGH — the effect is limited to the background alpha of outline buttons.
  - Blind spot: Hover feedback contrast at 10% was not measured.
- **Fix B**: Retune `.dark --input` up (e.g. white 33%) so `input/30` ≈ the old 10%.
  - Strength: Restores the islands' look without touching them.
  - Tradeoff: Also brightens every `border-input` / input field border app-wide; a new token retune would need its own visual check.
  - Confidence: MED — the knock-on effects on inputs are not checked.
  - Blind spot: Effect on form fields in `/add`, `/profile` and auth.
- **Decision**: FIXED via Fix A — side effect recorded in tokens.md

### F4 — lint-staged runs the check under three separate keys

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: package.json:74-82
- **Detail**: Three glob keys each run `node scripts/check-ui-literals.mjs`. A commit touching all three runs it three times. lint-staged runs keys concurrently, so the read-only check can read `dashboard.astro` while `eslint --fix` (the `*.{ts,tsx,astro}` key) rewrites it. Also, `src/pages/dev/**` triggers on any dev page, but the script only scans its fixed list.
- **Fix**: Merge into one key `"{src/pages/dashboard.astro,src/components/dashboard/**,src/pages/dev/dashboard-states.astro}"`.
- **Decision**: FIXED — lint-staged keys merged into one brace glob; hook re-tested (planted text-blue-300 rejected)

### F5 — AGENTS.md promises more than the guard enforces

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: AGENTS.md:53, scripts/check-ui-literals.mjs:15-18
- **Detail**: AGENTS.md forbids "arbitrary values (`-[12px]`)" generally, but the /10x-ui regex only catches `-[<n>px|rem]`. `-[3em]`, `-[50%]` and `bg-[var(--x)]` pass. Prefixes `decoration`, `caret`, `accent` and `placeholder` are not covered either.
- **Fix**: Reword AGENTS.md to "arbitrary px/rem values" so the rule matches what the check enforces (the regex is the plan's contract).
- **Decision**: FIXED — AGENTS.md now says "arbitrary px/rem values"

### F6 — Queue count fetches up to 100 full rows

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/dashboard.astro:15
- **Detail**: `loadReviewQueue(client, { limit: 100 })` returns full card rows only to read `.length`. The plan accepted this (Performance Considerations). The count includes new cards as well as due ones, which matches `/review`.
- **Fix**: None now; a count-only SQL function is a possible later follow-up (needs a migration plus a `contract-surfaces.md` entry).
- **Decision**: ACCEPTED — cost accepted by the plan; count-only RPC is a possible later follow-up

### F7 — `bg-cosmic` couples to `--popover`; dark surfaces are translucent

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/styles/global.css:120-122, .dark block
- **Detail**: The page gradient's middle stop is `var(--popover)`, so retuning popover changes every page background. `--card`, `--secondary`, `--muted` and `--accent` are translucent in `.dark`, which looks fine on `bg-cosmic` but will show through in stacked or sticky surfaces of future shadcn components.
- **Fix**: Note both in `tokens.md` so the next token retune knows.
- **Decision**: FIXED — both notes added to tokens.md
