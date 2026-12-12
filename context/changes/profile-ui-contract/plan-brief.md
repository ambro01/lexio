# Profile UI contract — Plan Brief

> Full plan: `context/changes/profile-ui-contract/plan.md`
> Research: `context/changes/profile-ui-contract/research.md`

## What & Why

`/profile` is the last settings view still built on Tailwind palette classes and local copies of shared helpers. It also has a real bug: if the profile read fails, the page shows an empty form, and saving it erases the user's real CEFR level and AI model. This change puts the view on the design-system contract and closes that path.

## Starting Point

- **Hard-coded values:** `profile.astro` and `ProfileForm.tsx` have 22 hard-coded values in total and no role tokens.
- **Local copies:** the form copies `inputClass`, the spinner, the error box and `requestJson`, and overrides the `Button` colours.
- **Read failure:** a failed `getProfile` is caught and replaced with nulls (`profile.astro:14-18`), while `POST /api/profile` replaces both fields.
- **No contract coverage:** the view has no states page, no guard entry and no AGENTS.md mention.

## Desired End State

- `/profile` looks like `/generate`: a card, a plain heading, a ghost back link, native selects with the shared focus ring, a default Save button, `text-success`, and the shared `ErrorBox` with a retry button when the error is retryable.
- A failed read logs `profile_page_failed` and shows an alert with a reload link, with no form.
- `/dev/profile-states` shows every state, and the literal guard covers the profile files.

## Key Decisions Made

| Decision                | Choice                                                        | Why (1 sentence)                                                         | Source          |
| ----------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------- |
| Read-failure UI         | Alert + reload link, no form                                  | Removes the overwrite path entirely and reuses the `/collection` pattern | Plan            |
| No-client branch        | Same alert                                                    | Matches `/collection`; it is a safety net behind middleware              | Plan            |
| Save retry              | `requestJson` + `ErrorBox` retry only when `canRetry(status)` | Same rule as every other island (AGENTS.md:59)                           | Plan            |
| Heading                 | Plain `text-foreground`, no gradient                          | Matches `/generate`, `/add`, `/collection`; a gradient has no token form | Plan            |
| Sink states             | Export `SaveStatus`; `useId()` for select ids                 | Add-word precedent: no test-only props, no duplicate ids                 | Plan / Research |
| `<select>`              | Native with shared `inputClass`/`optionClass`                 | Decided in collection-ui-contract                                        | Research        |
| New tokens / components | None                                                          | Every role already exists in `global.css`                                | Research        |
| `isProfile`             | Stays local                                                   | It has a single consumer                                                 | Plan            |

## Scope

**In scope:**

- `profile.astro`, `ProfileForm.tsx` and the new `ProfileLoadError.astro`;
- `/dev/profile-states`;
- `check-ui-literals.mjs`, the lint-staged pattern and AGENTS.md.

**Out of scope:**

- API or service changes;
- the full-replace POST semantics;
- moving `shared.tsx`;
- shadcn select;
- new tests;
- other views.

## Architecture / Approach

`profile.astro` reads the profile during SSR. On success it mounts `ProfileForm`. On failure or with no client it logs and renders `ProfileLoadError` instead, so no code path can POST over the real settings.

`ProfileForm` keeps its own state but uses the `shared.tsx` helpers for fields, requests, the spinner and errors. It exposes `SaveStatus` so the states page can render the saved and error states directly.

## Phases at a Glance

| Phase                           | What it delivers                                                                           | Key risk                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| 1. View on tokens and safe read | Live `/profile` on tokens and shared helpers; alert instead of a null form on read failure | Forcing a read failure for the manual check, then reverting it        |
| 2. States, guard and rule       | `/dev/profile-states`, guard over 27 files, AGENTS.md line                                 | lint-staged must stay one glob key (several keys race eslint `--fix`) |

**Prerequisites:** local Supabase and a signed-in user for the manual checks. Do not run `npm run build` while `astro dev` is running.
**Estimated effort:** ~1 session across 2 phases.

## Open Risks & Assumptions

- I assume the no-client branch is unreachable while signed in, because middleware redirects first. This was inferred from `middleware.ts`, not tested.
- The sink's forms hit the real `/api/profile` when signed in. The page says so.

## Success Criteria (Summary)

- `/profile` passes the literal guard and matches the sibling pages, with a visible focus ring on every control.
- A failed profile read can never lead to saving nulls over the user's settings.
- Every state is reviewable on `/dev/profile-states`.
