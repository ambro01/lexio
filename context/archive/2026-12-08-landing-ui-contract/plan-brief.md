# Landing UI contract — Plan Brief

> Full plan: `context/changes/landing-ui-contract/plan.md`
> Research: `context/changes/landing-ui-contract/research.md`

## What & Why

The anonymous landing page `/` still shows the "10x Astro Starter" template. Its copy is in English on a `lang="pl"` page, it has 27 lines of hardcoded palette and px values, its CTAs are hand-built with no focus ring, and its Topbar is dead code. A visitor never learns what Lexio does. This change puts `/` under the same UI contract as the dashboard, collection, add and generate pages, closing deferral D2.

## Starting Point

`index.astro` renders `Welcome.astro`, which imports `Topbar.astro`. Only anonymous visitors reach it, because middleware sends a signed-in user to `/dashboard`. Everything the view needs already exists: `.dark` role tokens, `bg-cosmic`, `buttonVariants` and the `bg-card` card pattern.

## Desired End State

A Polish landing on tokens:

- a slim "Lexio" header with a ghost "Zaloguj się" link;
- a hero explaining "lesson PDF/text → AI flashcards with Polish translations → spaced review", with "Załóż konto" (primary) and "Zaloguj się" (outline) CTAs;
- three `bg-card` feature cards;
- a soft primary-colour glow.

`Topbar.astro` is deleted, the guard covers the landing (23 files), and `/dev/landing-states` shows every state.

## Key Decisions Made

| Decision        | Choice                                                                  | Why (1 sentence)                                                                                | Source   |
| --------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------- |
| Topbar          | Delete; inline brand header in `Welcome`                                | Its signed-in branch can never render on `/`, and the anonymous branch only duplicated the CTAs | Plan     |
| Decoration      | 1–2 orbs in `bg-primary/*` with scale sizes; star field dropped         | Keeps the cosmic feel with no new tokens, and nothing hides from the guard                      | Plan     |
| Heading         | Plain `text-foreground` h1 with one `text-primary` accent word          | No gradient-text token exists, and adding one for one page isn't worth it                       | Plan     |
| Copy            | Polish draft from `prd.md:21-30`, user reviews at the phase 1 gate      | Unblocks implementation and keeps the copy grounded in the PRD                                  | Plan     |
| Error state     | Config `Banner` shown as-is in the kitchen sink; tokenizing it deferred | Banner is shared by every page, so changing it breaks the one-view scope                        | Plan     |
| Empty / loading | N/A                                                                     | Static page, with no data and no client fetch                                                   | Research |
| Components      | `buttonVariants` + role classes, no new shadcn `Card`                   | Matches four earlier contract changes                                                           | Research |
| Guard wiring    | `FILES` **and** the lint-staged brace glob                              | The glob is a second touchpoint, and the precedent extends both                                 | Research |

## Scope

**In scope:** `Welcome.astro` rewrite, `Topbar.astro` deletion, `index.astro` title, `/dev/landing-states`, `check-ui-literals.mjs` + `package.json` lint-staged, AGENTS.md "UI contract", follow-up notes.

**Out of scope:** tokenizing `Banner.astro`; translating or tokenizing the auth pages; decoration tokens or utilities; a shadcn `Card`; middleware, `Layout` or smoke changes.

## Architecture / Approach

`Welcome.astro` stays a prop-less presentational component, built only from role classes and `buttonVariants`, with `Topbar` folded into an inline `<header>`. Phase 2 copies the established kitchen-sink, guard and rule pattern from `dev/dashboard-states.astro` and the generate change.

## Phases at a Glance

| Phase                     | What it delivers                                                                              | Key risk                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1. View on tokens         | Polish landing on tokens, Topbar gone, screenshot + copy review                               | Copy wording needs edits; focus ring clipped by root `overflow-hidden` |
| 2. States, guard and rule | `/dev/landing-states`, guard at 23 files in CI + pre-commit, AGENTS.md rule, follow-ups noted | lint-staged glob drifting from `FILES`                                 |

**Prerequisites:** none. Run `npm run dev` for screenshots (don't build while it runs); smoke needs local Supabase.
**Estimated effort:** ~1 session across 2 phases.

## Open Risks & Assumptions

- The draft Polish copy is a proposal. The user may rewrite it at the phase 1 gate, which changes text only, not structure.
- The CTAs lead to English auth pages until the auth follow-up lands.
- The error view still shows hex-styled Banner colours until the Banner follow-up lands.

## Success Criteria (Summary)

- An anonymous visitor on `/` understands in Polish what Lexio does and can sign up or sign in with the keyboard, with a visible focus ring.
- `npm run check:ui-literals` covers the landing and fails on any palette class, colour literal or arbitrary px/rem value there.
- `/dev/landing-states` shows each of the 7 states or marks it N/A with a reason.
