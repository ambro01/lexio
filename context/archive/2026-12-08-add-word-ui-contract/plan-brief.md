# Add Word UI Contract — Plan Brief

> Full plan: `context/changes/add-word-ui-contract/plan.md`
> Research: `context/changes/add-word-ui-contract/research.md`

## What & Why

Move `/add` (Dodaj słowo) onto the design-system contract already used by `/dashboard` and `/collection`. Today the view has 64 hard-coded colour hits and 0 role tokens, 7 form fields without a visible keyboard focus ring, buttons whose look is overridden, private copies of the island helpers, and a "Spróbuj ponownie" button that is offered even when retrying can't help (AI not configured, signed out).

## Starting Point

Tokens (`global.css`), primitives (`Button`, `Input`, `Textarea`, `Badge` in `src/components/ui`), tokenised island helpers (`shared.tsx`) and the `check:ui-literals` guard all exist. `/add` uses none of them. Its card, `ProposalReviewItem`, is also rendered by `/generate`.

## Desired End State

`/add` is built from `bg-card`, `text-foreground`/`muted-foreground`, `Button` variants without overrides, `Input`/`Textarea`/`Badge`, and `destructive` for errors; every field has a focus ring and validation problems mark the fields with `aria-invalid`. Retry appears only for network failures and 500/502/504. `/dev/add-states` shows every state; the guard covers `/add` in CI and in the pre-commit hook.

## Key Decisions Made

| Decision                     | Choice                                                                     | Why (1 sentence)                                                                 | Source   |
| ---------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------- |
| Design-system variant        | Extend the existing contract                                               | Tokens, primitives, helpers and guard exist; no new palette                      | Research |
| `ProposalReviewItem` scope   | In scope; `/generate` changes as an accepted side effect (regression shot) | Otherwise `/add` can't pass its own guard and the card's fields stay ringless    | Plan     |
| Retry set (fill and save)    | Retry only for network (`null`), 500, 502, 504                             | Those can recover on their own; 503/401/400/415/409 fail the same way every time | Plan     |
| Retry rule location          | Pure `canRetry(status)` in `src/lib/utils.ts`, unit-tested                 | vitest only collects `src/**/*.test.ts`; one rule for both calls                 | Plan     |
| Merged-info icon             | `text-primary` (heading `text-foreground`), no `--warning` token           | Informational, visibly distinct from the green success check                     | Plan     |
| Request helper               | `requestJson(…, "POST", …)` from `shared.tsx` replaces `postJson`          | Same messages and result shape; one source for island requests                   | Research |
| Kitchen-sink reach of states | Exported `SavedMessage` + dev wrapper island for `ProposalReviewItem`      | Astro can't pass callbacks to islands; avoids test-only props on `AddWord`       | Plan     |
| Pre-commit guard             | lint-staged glob widened to every guarded file                             | Today collection files skip the hook                                             | Research |

## Scope

**In scope:**

- `add.astro`, `AddWord.tsx`, `ProposalReviewItem.tsx`, `src/lib/utils.ts` (+ test), `shared.tsx` header comment
- `src/pages/dev/add-states.astro`, `src/components/dev/ProposalReviewStates.tsx`, `scripts/check-ui-literals.mjs`, `package.json` (lint-staged), `AGENTS.md`

**Out of scope:**

- Other `/generate` islands and `ProfileForm` (D1), a shared page shell (D2), `/review` and `actionClass` (D3)
- New tokens, API/status changes, prop changes, copy changes, Playwright, new dependencies

## Architecture / Approach

Behaviour → pixels → lock. Phase 1 swaps `AddWord`'s private helpers for the shared kit and fixes retry; phase 2 puts the shell, the island and the shared card on role tokens (pattern: `collection.astro` shell, `CollectionCard` card); phase 3 renders the state matrix and puts the files under the guard and the rule. Scan count and screenshots (desktop + 375 px) after each visual phase.

## Phases at a Glance

| Phase                            | What it delivers                                                     | Key risk                                                       |
| -------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1. Shared helpers and retry rule | `AddWord` on `requestJson`/`ErrorBox`/`Spinner`/`Input`; `canRetry`  | `datalist` suggestions lost when swapping to `Input`           |
| 2. View on tokens                | Shell, island and card with 0 literals; `SavedMessage`               | `/generate` regression (rejected row, edit mode)               |
| 3. States, guard and rule        | `/dev/add-states`, guard over 14 files, wider lint-staged, AGENTS.md | Interactive states in the kitchen sink need the wrapper island |

**Prerequisites:** local dev with Supabase and a signed-in user; `OPENROUTER_API_KEY` present for the fill path and absent for the 503 check (see memory "Local smoke setup").
**Estimated effort:** ~1–2 sessions across 3 phases.

## Open Risks & Assumptions

- `/generate` will look half-tokenised (card clean, rest palette) until its own change.
- A transient platform 503 (not the app's `not_configured`) shows no retry button; the user resubmits with the form button.
- shadcn `Input` height may differ slightly from the current fields; acceptable.

## Success Criteria (Summary)

- Hard-coded scan on the `/add` files = 0, enforced in CI and pre-commit.
- Visible keyboard focus on every field and control of `/add`; errors in `destructive`; no dead retry button.
- `/dev/add-states` shows all 7 states; `/generate` has no regression.
