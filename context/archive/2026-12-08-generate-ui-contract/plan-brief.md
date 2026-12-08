# Generate UI Contract — Plan Brief

> Full plan: `context/changes/generate-ui-contract/plan.md`
> Research: `context/changes/generate-ui-contract/research.md`

## What & Why

Put `/generate` (Nowa lekcja) on the same UI contract as `/dashboard`, `/collection` and `/add`: role tokens, `ui` primitives and the shared island helpers. Since add-word, the page is half-migrated: a tokenised review card sits inside a legacy glass shell with purple buttons, palette errors, fields without a focus ring, a retry button that can never succeed on 401/503, and a tablist without arrow keys.

## Starting Point

4 files, 81 hard-coded-scan hits. `LessonGenerator.tsx` keeps local copies of `postJson`, `ErrorBox`, `inputClass` and the spinner that `shared.tsx` already provides on tokens. None of the files is guarded by `check:ui-literals`, and there is no kitchen sink for the view.

## Desired End State

`/generate` reads as the same app as `/add`: `bg-card` shell, default/outline buttons, focus rings on every field and tab, destructive errors, muted notices, a solid sticky bar. Retry appears only for network/500/502/504. The Tekst/PDF tabs are one Tab stop with Left/Right/Home/End. `/dev/generate-states` shows every state, and the guard covers 20 files in CI and on commit.

## Key Decisions Made

| Decision                                         | Choice                                                                                                 | Why (1 sentence)                                                                    | Source   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | -------- |
| Contract variant                                 | Extend the existing design system; no new palette                                                      | Three changes already built it; this is one more view                               | Research |
| Retry rule                                       | `requestJson` + `canRetry(status)` as `AddWord` does                                                   | 401/503 fail the same way on every retry                                            | Research |
| Tabs                                             | Full WAI-ARIA tabs: roving `tabIndex`, Left/Right/Home/End, pure `nextTabIndex` helper with unit tests | Keeps the existing tab/panel semantics and makes them true                          | Plan     |
| Sticky bar                                       | `bg-background/80` + `backdrop-blur-md`, `border-border`                                               | `--card`/`--muted` are translucent under `.dark`; scrolled cards would show through | Plan     |
| Amber warnings (truncated PDF, unreadable pages) | `text-muted-foreground` + `TriangleAlert` icon in `text-primary`                                       | No `--warning` token, rejected twice before; follows collection/add-word            | Plan     |
| Kitchen sink for draft/done                      | Export `DraftHeader` and `DoneSummary`, dev wrapper `GenerateDraftStates`, ids via `useId()`           | Follows the add-word `SavedMessage` pattern; every state deterministic              | Plan     |
| PDF error                                        | Shared `ErrorBox` without retry                                                                        | Picking the file again is the retry                                                 | Plan     |
| `transcribePage`, `isAcceptSetResult`            | Left as they are                                                                                       | Not drop-ins / out of scope                                                         | Research |

## Scope

**In scope:**

- `generate.astro` shell, `LessonGenerator`, `PdfLessonInput`, `TooEasyGroup` on tokens
- Retry rule, tab keyboard model, focus rings, unique ids
- `/dev/generate-states` + `GenerateDraftStates`, guard + lint-staged, `AGENTS.md`

**Out of scope:**

- Other legacy pages (`/review`, profile, stats, auth), shared page shell, `--warning` token
- Copy changes (fallback "Spróbuj ponownie." suffix — add-word F3)
- `ProposalReviewItem`, API endpoints, draft logic, new dependencies

## Architecture / Approach

Behaviour → pixels → lock. Phase 1 changes what the island does (shared helpers, retry, keyboard) with a unit-tested helper. Phase 2 changes only how it looks and splits out two presentational components. Phase 3 renders the state matrix and makes the guard enforce it.

## Phases at a Glance

| Phase                                          | What it delivers                                                                     | Key risk                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| 1. Shared helpers, retry rule and tab keyboard | No local helper copies; focus ring on fields; retry only when useful; arrow-key tabs | Focus management on a tab switch while the panel re-renders                    |
| 2. View on tokens                              | 0 scan hits on 4 files; `DraftHeader`/`DoneSummary` exported; `useId` ids            | Sticky bar legibility; tailwind-merge overrides left in `className`            |
| 3. States, guard and rule                      | `/dev/generate-states`, guard on 20 files, `AGENTS.md` rule                          | Two `LessonGenerator` instances on one page sharing the localStorage draft key |

**Prerequisites:** local Supabase and dev server per `README.md`; `OPENROUTER_API_KEY` optional (its absence is a test case).
**Estimated effort:** ~2–3 sessions across 3 phases.

## Open Risks & Assumptions

- The kitchen sink renders the real `LessonGenerator` with a dev `userId`; if someone generates there successfully (dev session), it writes a draft under that key and the form cell turns into a draft. Acceptable for a dev page; clear it with "Odrzuć szkic".
- The scanning progress state is not reachable in the kitchen sink (needs a scanned PDF and the endpoint); it is marked N/A in the matrix.

## Success Criteria (Summary)

- `/generate` is visually consistent with `/add` and `/collection` at desktop and 375 px, with visible focus everywhere.
- No dead retry button; tabs fully keyboard-operable.
- `npm run check:ui-literals` fails if a palette class returns to any `/generate` file.
