# Collection UI Contract — Plan Brief

> Full plan: `context/changes/collection-ui-contract/plan.md`
> Research: `context/changes/collection-ui-contract/research.md`

## What & Why

Move `/collection` onto the design-system contract that the dashboard already uses: token roles from `global.css` and components from `src/components/ui`. Today the view has 50 hard-coded colour hits and 0 tokens, form fields without a visible keyboard focus, and buttons whose look is overridden. As a result it looks like a different app from the dashboard and doesn't respond to token changes.

## Starting Point

`dashboard-ui-contract` activated the dark tokens (`class="dark"`), established `buttonVariants`, the kitchen sink `/dev/dashboard-states` and the `check:ui-literals` guard. The collection island (`CollectionBrowser`, `CollectionCard`, `TagChips`, `shared.tsx`) uses none of these; its helpers in `shared.tsx` are also imported by `/review`.

## Desired End State

`/collection` is built from `bg-card`, `text-foreground`/`muted-foreground`, `Button` without overrides, `Input`/`Textarea`/`Badge` from shadcn and `destructive` for errors. Every control has a visible focus ring, and the empty state has two clear CTAs. `/dev/collection-states` shows all 7 states, and the guard and AGENTS.md keep the collection under the contract.

## Key Decisions Made

| Decision                         | Choice                                                                 | Why (1 sentence)                                              | Source   |
| -------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------- | -------- |
| Design-system variant            | Extend the dashboard's contract                                        | Tokens and `Button` exist; no second palette or `shadcn init` | Research |
| Notice after removing a card     | `text-muted-foreground` + `Info` icon, no `--warning`                  | It's information, not a warning; no global token addition     | Plan     |
| CEFR select                      | Native `<select>` on input tokens                                      | Zero new deps, native mobile picker, same focus as `Input`    | Plan     |
| `/review` (imports `shared.tsx`) | Tokenise `shared.tsx` in place, `/review` only a regression screenshot | One source of helpers; `ReviewSession.tsx` not touched        | Plan     |
| `actionClass`                    | Stays exported as `""` (legacy for `/review`)                          | Removing it would break `ReviewSession` without editing it    | Plan     |
| Fields                           | shadcn `Input`/`Textarea`/`Badge`                                      | They have focus-visible and `aria-invalid` from tokens        | Research |
| Edit mode in the kitchen sink    | Reached by clicking "Edytuj", no test-only prop                        | Doesn't change the component's API for the gate's sake        | Plan     |

## Scope

**In scope:**

- `collection.astro`, `CollectionBrowser.tsx`, `CollectionCard.tsx`, `TagChips.tsx`, `shared.tsx`
- `src/components/ui/{input,textarea,badge}.tsx` (shadcn add)
- `src/pages/dev/collection-states.astro`, `scripts/check-ui-literals.mjs`, `AGENTS.md`

**Out of scope:**

- `ReviewSession.tsx` and the other islands with copies of `inputClass`/`actionClass` (D1)
- A shared page shell (D2), `window.confirm` (D3), copy changes, a `--warning` token, Radix select, Playwright

## Architecture / Approach

Order per 10x-ui: library (shadcn add) → token roles in the one shared place (`shared.tsx`) → the view from components → the state matrix + guard + rule. After each visual phase: the scan (the count goes down to 0) and screenshots at desktop and 375 px.

## Phases at a Glance

| Phase                       | What it delivers                                        | Key risk                                                  |
| --------------------------- | ------------------------------------------------------- | --------------------------------------------------------- |
| 1. Components               | `input`, `textarea`, `badge` in `src/components/ui`     | The CLI modifying `global.css`/`components.json` (reject) |
| 2. Shared helpers on tokens | `shared.tsx` with 0 literals; `/review` picks this up   | A visual regression on `/review` (screenshot)             |
| 3. The collection view      | Shell, card, chips, empty state, notice on tokens       | twMerge: leftover colour classes overriding variants      |
| 4. States, gate and guard   | `/dev/collection-states`, guard over 9 files, AGENTS.md | Edit mode reachable only by clicking in the kitchen sink  |

**Prerequisites:** a local dev with Supabase and a user with cards and one without (see memory "Local smoke setup").
**Estimated effort:** ~1–2 sessions across 4 phases.

## Open Risks & Assumptions

- `/review` will look halfway (helpers on tokens, the rest literals) until its own change.
- The shadcn `Input` in the new-york style may have a different height from the current fields (`py-2`), so the card's layout may shift slightly; that's acceptable.

## Success Criteria (Summary)

- The hard-coded scan on the collection files = 0 and `check:ui-literals` guards them in CI and pre-commit.
- Keyboard focus visible on every control of `/collection`; errors in `destructive`.
- The kitchen sink shows all 7 states; `/review` has no regression.
