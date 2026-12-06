# Dashboard UI Contract — Plan Brief

> Full plan: `context/changes/dashboard-ui-contract/plan.md`
> Research: `context/changes/dashboard-ui-contract/research.md`

## What & Why

The dashboard is built from Tailwind palette classes and a hex gradient while the repo's shadcn tokens sit unused, so every new view invents its own shades and keyboard focus is barely visible. Worse, a signed-in user never lands on it: sign-in redirects to the starter template hero. This change puts one view — the dashboard — on the token + component contract, makes it the landing screen, gives it one useful number, and leaves a guard so the next agent keeps the contract.

## Starting Point

`src/styles/global.css` ships light `:root` and dark `.dark` tokens published through `@theme inline`, but no page reads them and `.dark` is never active. `dashboard.astro` has 13 hard-coded-value hits, six equal-weight purple links, a hand-built Sign out button, dev copy and mixed EN/PL. `src/components/ui/button.tsx` (`buttonVariants`) exists and is unused by any `.astro` page.

## Desired End State

Signing in (or opening `/` while signed in) lands on a Polish dashboard made only of token classes and `buttonVariants`: "Do powtórki: N" with a primary "Zacznij powtórkę", primary/secondary actions with visible focus, an empty state when nothing is queued and an inline error if the queue read fails. A dev-only `/dev/dashboard-states` page shows all states; `npm run check:ui-literals` fails CI and pre-commit on any literal in the dashboard files; `AGENTS.md` says where tokens and components live.

## Key Decisions Made

| Decision              | Choice                                                                               | Why (1 sentence)                                                                    | Source   |
| --------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | -------- |
| Design-system variant | Extend existing shadcn tokens + `buttonVariants`, no second palette or `shadcn init` | The contract already exists; the view just doesn't read it                          | Research |
| Dark look placement   | Retune `.dark`, set `class="dark"` on `<html>`                                       | shadcn convention; dark stays at the token layer and a light theme remains possible | Plan     |
| Success colour        | New `--success` role in `:root`/`.dark` + `@theme inline`                            | Semantic role for every future confirmation message                                 | Plan     |
| Dashboard data        | Review-queue count + "Zacznij powtórkę" CTA                                          | Gives the screen a first action and makes empty/error real states                   | Plan     |
| Count meaning         | Length of the general session queue (due + new), cap 100 → "100+"                    | The number matches what the button leads to (0 overdue + 20 new → "20")             | Plan     |
| Landing               | Sign-in and signed-in `/` → `/dashboard`                                             | Every entry point reaches the user's screen                                         | Plan     |
| Guard                 | `check:ui-literals` Node script in CI + lint-staged, plus AGENTS.md rule             | A failing check beats a forgotten rule; no new dependency                           | Plan     |
| Visual gate           | Dev-only kitchen-sink page + manual screenshots (desktop, 375 px)                    | No screenshot runner in the repo; don't install one for this                        | Research |

## Scope

**In scope:**

- `.dark` token values, `--success`, token-based `bg-cosmic`, `class="dark"` + `lang="pl"` in `Layout.astro`
- Dashboard rebuilt as `DashboardView.astro` with queue count, empty and error states
- Sign-in / `/` redirect and smoke assertions
- Kitchen sink `/dev/dashboard-states`, `check:ui-literals`, AGENTS.md UI block

**Out of scope:**

- Restyling other views, the landing page, `Banner.astro` (deferred D1–D3)
- Light theme / toggle, shared page-shell component, Playwright, new dependencies
- Split due/new counts, per-tag queues

## Architecture / Approach

Token values change globally, but only the dashboard switches from palette classes to role classes. `dashboard.astro` loads the queue (`loadReviewQueue`, limit 100) and passes a prop union (`ok` with count/label/empty, or `error`) to a presentational `DashboardView.astro`; the kitchen sink renders the same component from hand-made props. A pure `queueSummary` helper owns the "100+" rule and is unit-tested.

## Phases at a Glance

| Phase                           | What it delivers                                                                                               | Key risk                                                           |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 1. Token layer                  | Cosmic look in `.dark`, dark mode active, `--success`, token-based `bg-cosmic`, values recorded in `tokens.md` | Default-variant Buttons in React islands change look app-wide      |
| 2. Dashboard view + entry point | Token-only Polish dashboard with hierarchy and focus; users land on it                                         | Smoke assertions out of sync with redirects                        |
| 3. Data & states                | Queue count, empty/error, `DashboardView`, kitchen sink with 7-state matrix                                    | Queue read failure must not break the page                         |
| 4. Guard                        | `check:ui-literals` in CI + pre-commit, AGENTS.md rule                                                         | Script scoped to dashboard files only until later changes widen it |

**Prerequisites:** local Supabase for smoke (`context/foundation` smoke setup); commit the pending `.claude/`/`CLAUDE.md` tooling edits separately first.
**Estimated effort:** ~2 sessions across 4 phases.

## Open Risks & Assumptions

- Assumes the app stays dark-only for now; a light theme would need its own `:root` tuning pass.
- Other views keep palette classes; they look the same only because they don't read tokens — later changes migrate them.
- Matrix: loading is N/A (SSR read, no client fetch); disabled is N/A on the live view (empty state replaces the CTA) and shown on the kitchen sink as reference.

## Success Criteria (Summary)

- A signed-in user lands on the dashboard and sees how many cards wait, with one obvious next action.
- Hard-coded scan on the dashboard files is 0 and stays 0 because CI and pre-commit enforce it.
- Every dashboard control has a visible focus ring; all 7 states are shown or justified on the kitchen sink.
