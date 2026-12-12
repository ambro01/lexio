# Stats UI contract — Plan Brief

> Full plan: `context/changes/stats-ui-contract/plan.md`
> Research: `context/changes/stats-ui-contract/research.md`

## What & Why

`/stats` is the last signed-in, non-auth view still on Tailwind palette classes: a glass card, a gradient heading, blue/white helper text, green/amber verdicts and a hand-copied error block. This plan moves it onto the design-system contract the other seven views already follow, so a token change reaches `/stats` and the guard stops palette classes from coming back.

## Starting Point

`src/pages/stats.astro` (178 lines) holds the SSR read, the formatting helpers and all markup in one file. The guard's regex finds 28 matches on 22 lines, and the page uses no role tokens and no shared components. It is absent from the guard, lint-staged, AGENTS.md and the dev kitchen sinks.

## Desired End State

`/stats` matches `/profile`: a `bg-card` card, a `text-foreground` heading and a ghost back link. Labels are muted and values are foreground. "✓ osiągnięty" is shown in `text-success` and "✗ poniżej celu" in muted text. A failed read shows the shared `LoadError`, and empty data shows "Brak danych." with a "Wygeneruj pierwszą lekcję" button link. `/dev/stats-states` shows every state from fixtures, and the guard covers 33 files.

## Key Decisions Made

| Decision              | Choice                                                       | Why (1 sentence)                                                         | Source   |
| --------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------ | -------- |
| "Poniżej celu" colour | `text-muted-foreground`; ✗ text carries meaning              | No warning role exists, and review-ui-contract rejected adding one.      | Plan     |
| "Osiągnięty" colour   | `text-success`                                               | Existing role, already used by cleaned views.                            | Research |
| Table                 | Plain `<table>` on tokens; `ui/table` deferred               | One table, no existing component, and the repo's other tables are plain. | Plan     |
| Empty-state CTA       | "Brak danych." + default `buttonVariants` link to /generate  | Clear next action with the shared focus ring.                            | Plan     |
| Error state           | Shared `LoadError`                                           | The block is a hand copy of it on palette reds.                          | Research |
| Sink rendering        | Split into `StatsView.astro` (`stats: QualityStats \| null`) | Dashboard precedent; lets the sink pass `buildQualityStats` fixtures.    | Research |
| Arbitrary width       | `min-w-[28rem]` → `min-w-md`                                 | Same 28rem on the Tailwind v4 container scale.                           | Research |

## Scope

**In scope:**

- `stats.astro` reduced to the SSR read; new `src/components/stats/StatsView.astro` on tokens
- `/dev/stats-states` with 6 labelled views and the 7-state matrix
- Guard `FILES`, the lint-staged glob, the AGENTS.md rule and the `LoadError` comment

**Out of scope:**

- New tokens (`--warning`), `shadcn init`, `ui/table`
- Stats service, RPC, `quality-stats.ts` and the metric rules (target, one-decimal verdict)
- Unit/E2E tests (Module 3)

## Architecture / Approach

`stats.astro` (Layout + `bg-cosmic` frame + SSR read, `null` on failure) → `StatsView.astro` (card, header, error/empty/data branches, helpers). `/dev/stats-states` renders `StatsView` with fixtures built by the pure `buildQualityStats`, so no Supabase is needed.

## Phases at a Glance

| Phase                              | What it delivers                                               | Key risk                                                     |
| ---------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------ |
| 1. View on tokens and shared error | Split page, all literals on roles, `LoadError`, button CTA     | Helper move changing a figure or verdict (checked in 1.6)    |
| 2. States, guard and rule          | `/dev/stats-states`, guard + lint-staged (33 files), AGENTS.md | Sink fixture not hitting the boundary case (75,0% → reached) |

**Prerequisites:** local Supabase with an account that has outcomes, for the manual comparison in 1.6.
**Estimated effort:** ~1 session across 2 phases.

## Open Risks & Assumptions

- Muted "poniżej celu" is quieter than today's amber; the ✗ text is assumed sufficient (same as the review cleanup).
- At 375 px the table keeps scrolling horizontally inside its container. This is existing behaviour and not a charge.

## Success Criteria (Summary)

- `/stats` looks like the other cleaned pages and shows the same numbers and verdicts as before.
- `npm run check:ui-literals` passes over 33 files and fails on a re-added palette class in `StatsView.astro`.
- `/dev/stats-states` shows every state, and returns 404 outside dev.
