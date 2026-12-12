# Review UI contract — Plan Brief

> Full plan: `context/changes/review-ui-contract/plan.md`
> Research: `context/changes/review-ui-contract/research.md`

## What & Why

`/review` is the last signed-in view still styled with palette classes, a glass card and `Button` colour overrides. Changing a token therefore skips it, and nothing stops the next agent from adding more palette classes. It also tells a user who has tags "Nie masz jeszcze tagów" whenever the tag read fails. This change puts `/review` on the design-system contract, makes that message truthful, and closes the last `/review` exemption in AGENTS.md.

## Starting Point

`review.astro` (glass card, gradient heading, purple back link) mounts `ReviewSession.tsx`, a single 448-line island with start, empty, session and summary screens. The guard finds 49 palette matches in the two files and 0 role classes. A failed `listTags` becomes `[]`. `actionClass` (empty) survives in `shared.tsx` only for this file.

## Desired End State

`/review` looks like `/profile`: a `bg-card` card, a `text-foreground` heading and a ghost back link, with `Button` variants, `Badge`s and role colours throughout. In tag mode, a failed tag read shows an error with a reload button, while general mode keeps working. Session errors offer retry only when `canRetry`. `/dev/review-states` shows every state, the guard covers 30 files, and AGENTS.md has no `/review` exception.

## Key Decisions Made

| Decision           | Choice                                                                                                 | Why (1 sentence)                                                            | Source   |
| ------------------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- | -------- |
| Token mapping      | Research's literal → role table; no new token                                                          | Every literal has an existing role                                          | Research |
| Notice colour      | `text-muted-foreground` text + `Info` icon in `text-primary`                                           | Matches the repo's notice practice; avoids a `--warning` token for one view | Plan     |
| Selected mode      | `variant="default"` when pressed, `outline` otherwise                                                  | No colour classes on a `Button` `className`                                 | Plan     |
| Tag read failure   | `tags: Tag[] \| null`; `null` → `ErrorBox` with reload in tag mode only, "Zacznij" disabled            | Truthful copy without blocking general review, which needs no tags          | Plan     |
| No Supabase client | Treated as `null` (failed), with a log line                                                            | Same as `/profile`; "no client" is not "no tags"                            | Plan     |
| Retry rule         | Session `ErrorBox` retry only when `canRetry(status)`; start error stays without retry                 | Closes the written rule (`AGENTS.md:59`) the guard cannot check             | Plan     |
| Sink rendering     | Named presentational exports `StartForm`, `EmptyQueue`, `SessionSummary`, `SessionCard`; `useId()` ids | No test-only props; `StartForm` renders many times on one page              | Plan     |
| Pills and surface  | CEFR `Badge secondary`, "nowa" `Badge outline`, flashcard `bg-muted border-border`                     | Same as the collection and proposal cards                                   | Research |

## Scope

**In scope:**

- `review.astro` frame, and the tag read as `Tag[] | null`
- `ReviewSession.tsx`: tokens, variants, `Badge`, truthful tag mode, `canRetry`, `aria-describedby`, presentational exports
- Delete `actionClass` from `shared.tsx`
- `/dev/review-states`, guard `FILES`, lint-staged glob, AGENTS.md lines 55–56

**Out of scope:**

- New tokens or components; queue/FSRS/API changes; retry on the start error
- `/stats` cleanup; browser test suite; test-only props

## Architecture / Approach

`ReviewSession` keeps all state and requests and routes between four screens. In Phase 2 each screen becomes an exported component that only draws, so the dev page can render every state from fixed props, as `/dev/profile-states` does with `SaveStatus`. The page passes `null` to say "tags could not be read". Only tag mode reacts to it.

## Phases at a Glance

| Phase                               | What it delivers                                                                | Key risk                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1. View on tokens and truthful tags | `/review` on tokens; tag-read error in tag mode; `canRetry`; `actionClass` gone | Selected mode as a solid primary button is louder than today's tint                |
| 2. States, guard and rule           | Presentational exports, `/dev/review-states`, guard 30 files, AGENTS.md         | The split changes behaviour by accident; Phase 2 manual step 2.6 re-runs a session |

**Prerequisites:** local Supabase and a signed-in user with at least one tag and some cards (see the local smoke setup).
**Estimated effort:** ~1–2 sessions across 2 phases.

## Open Risks & Assumptions

- `--muted` and `--card` are translucent under `.dark`. A `bg-muted` flashcard inside a `bg-card` card is assumed readable, based on the `DashboardView.astro:37` and `TooEasyGroup.tsx:45` precedent; the Phase 1 screenshot confirms it.
- The no-client branch is assumed unreachable for signed-in users (middleware). It is still treated as a failed read.

## Success Criteria (Summary)

- From the dashboard, `/review` looks and reacts like every other signed-in page, and a token change now reaches it.
- A user whose tag read failed is told so and can still run a general review. A user with no tags still gets the "add tags in Kolekcja" hint.
- `npm run check:ui-literals` covers `/review`, and `/dev/review-states` shows every state.
