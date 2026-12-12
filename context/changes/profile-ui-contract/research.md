---
date: 2026-12-12T20:48:55+01:00
researcher: Claude (Opus 5.5)
git_commit: a037993
branch: master
repository: lexio
topic: "Profile UI contract — audit of `/profile` (profile.astro → ProfileForm.tsx) against the existing design-system contract"
tags: [research, codebase, ui-contract, profile, ProfileForm, tokens]
status: complete
last_updated: 2026-12-12
last_updated_by: Claude (Opus 5.5)
---

# Research: Profile UI contract

**Date**: 2026-12-12T20:48:55+01:00
**Researcher**: Claude (Opus 5.5)
**Git Commit**: a037993 (uncommitted: this change folder, `.claude/launch.json`)
**Branch**: master
**Repository**: lexio

## Research Question

From `change.md` (opened by `/10x-ui src/pages/profile.astro`):

- confirm or correct the four candidate charges C1–C4 for `/profile`;
- check the hard-coded-value baseline;
- set out the facts the plan needs: tokens, shared helpers, the 7-state matrix, the data path behind the read-failure charge, the guard, and the AGENTS.md rule;
- list the open decisions.

## Summary

All four charges hold, with two corrections to `change.md`.

**Correction 1 (count):** the baseline has 16 matches on **8** lines, not 9.

- `ProfileForm.tsx` matches on lines `:19, :20, :21, :85, :110, :137, :145, :154`.
- `profile.astro` has 6 matches on 3 lines, which is correct as written.
- How this was measured: the guard's own regex (`scripts/check-ui-literals.mjs:32-38`) run over those two files on 2026-12-12.

**Correction 2 (cause):** the missing focus ring on the selects comes from the local `inputClass`, not from `primaryClass`.

- The local `inputClass` is `focus:border-purple-400 focus:outline-none` with no ring (`ProfileForm.tsx:18-19`).
- `primaryClass` (`:21`) overrides the **Button's** colours, radius and padding through tailwind-merge. It leaves the Button's own `focus-visible:ring-*` classes (`button.tsx:8`) alone, so the Save button still has a ring. That ring is purple only because `--ring` is purple under `.dark` (`global.css:64`).

The charges:

- **C1 (tokens):** the card is glass (`border-white/10 bg-white/10 text-white backdrop-blur-xl`, `profile.astro:24`). The `<h1>` has a blue→purple gradient (`:26`) and the back link is `text-purple-300` (`:29`). Labels are `text-blue-100/80` (`ProfileForm.tsx:85,110`), success is `text-green-300` (`:145`) and the error box is red palette (`:154`). The view has 0 role-token classes. Every role it needs already exists: `card`, `foreground`, `muted-foreground`, `primary`, `success`, `destructive`, `ring` and `popover` (`global.css:44-64`, published at `:80-103`).
- **C2 (shared component):** `ProfileForm.tsx` keeps local copies of four things that `src/components/collection/shared.tsx` already provides on tokens:
  - `inputClass`/`optionClass` (`:18-20` vs `shared.tsx:12-15`);
  - the spinner (`:137` vs `Spinner`, `shared.tsx:90-92`);
  - the error box (`:152-160` vs `ErrorBox`, `shared.tsx:94-118`);
  - `postProfile`, a near-verbatim copy of `requestJson` (`:27-54` vs `shared.tsx:24-59`).

  `primaryClass` puts `bg-*`/`text-*` on a `Button` `className`, which an earlier change banned (`context/archive/2026-12-08-add-word-ui-contract/plan.md:27`).

- **C3 (architecture, data loss):** a failed profile read renders as an empty profile and logs nothing (`profile.astro:11-19`). Two facts turn that into data loss:
  - `getProfile` **throws** on a store error (`profiles.service.ts:42-46`), so the `catch` sees a failure, not "no row yet".
  - `POST /api/profile` replaces **both** fields with the posted values: the zod schema requires both keys as nullable (`api/profile.ts:13-17`) and `saveProfile` upserts them.

  So a click on "Zapisz" from the fallback state saves `{cefrLevel: null, aiModel: null}` over the user's real settings.

- **C4 (architecture, contract coverage):** the following do not exist yet:
  - a `/dev/profile-states` page (`src/pages/dev/` has 5 `*-states.astro` files, none for profile);
  - profile files in `FILES` (`check-ui-literals.mjs:7-31`);
  - profile files in the lint-staged guard glob (`package.json:74`);
  - a mention of `/profile` in AGENTS.md "UI contract" (`AGENTS.md:50-59`).

## Charges

| #   | Charge                                                                                                                        | Verdict                                                             | Anchors                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| C1  | Missing tokens: palette classes on the card, heading, back link, labels, success and error                                    | Confirmed (6 + 16 guard matches)                                    | `profile.astro:24,26,29`; `ProfileForm.tsx:19-21,85,110,137,145,154`             |
| C2  | Missing shared component: local `inputClass`/`optionClass`/spinner/error box/`postProfile`; `primaryClass` overrides `Button` | Confirmed. Cause of the missing select ring corrected (see Summary) | `ProfileForm.tsx:18-21,27-54,135-137,152-160`; `shared.tsx:12-15,24-59,90-118`   |
| C3  | A failed read shows as an empty profile; saving erases the real settings                                                      | Confirmed via the service and API code                              | `profile.astro:11-19`; `profiles.service.ts:42-46`; `api/profile.ts:13-17,64-66` |
| C4  | No guard entry, no kitchen sink, no AGENTS.md mention                                                                         | Confirmed                                                           | `check-ui-literals.mjs:7-31`; `package.json:74`; `AGENTS.md:56`                  |

## Detailed Findings

### View structure

- The page frame is `bg-cosmic min-h-screen p-4` with one centred `max-w-xl` card (`profile.astro:23-24`). The sibling cleaned pages use the same frame, with the card as `bg-card text-card-foreground border-border rounded-2xl border` (`generate.astro:34-35`).
- The sibling heading is plain `text-foreground text-2xl font-bold` (`generate.astro:37`). Its back link is `buttonVariants({ variant: "ghost", size: "sm" })` (`generate.astro:42`), the form AGENTS.md requires in `.astro` files (`AGENTS.md:53`).
- `ProfileForm` is the only island on the page (`profile.astro:33`). It is imported only by `profile.astro:3`, based on a grep of `src/**/*.astro|tsx`.
- `ProfileForm` keeps its state in a discriminated `Status`: `idle | saving | saved | error{message}` (`ProfileForm.tsx:14`).
  - While saving, both selects and the button are disabled (`:91,116,135`).
  - Changing either select resets the status to `idle` (`:94,119`).
  - A successful save writes the server's echo back into state (`:71-73`).

### Data path

- **Read:** `getProfile` (`profiles.service.ts:42-48`) uses `.maybeSingle()`.
  - When no row exists it returns both fields `null`.
  - When the query errors it throws `ProfileStoreError`.
  - `toProfile` (`:34-39`) maps a stored CEFR value or model id that is no longer configured to `null`.
- **Client:** `createClient` returns `null` only when `SUPABASE_URL`/`SUPABASE_KEY` are missing (`src/lib/supabase.ts:6-9`, per the data-path agent). Middleware treats a missing client as signed out and redirects every protected route, `/profile` included (`src/middleware.ts:4,15,23`, per the agent). So the `if (client)` false branch at `profile.astro:13` should not be reachable while signed in. This is an inference; I did not test it.
- **Write:** `POST /api/profile` (`api/profile.ts:33`) is the only handler in the file; there is no GET (`grep '^export'` finds a single line, `:33`). Its responses:
  - success: 200 with the saved `Profile`;
  - errors, all `{error, message}` with Polish messages:
    - 401 `unauthorized` (`:35`);
    - 415 / 400 `bad_request` (`:40,44,51,56`);
    - 503 `not_configured` (`:61`);
    - 500 `store_failed` (`:71`).
- **Other readers of the profile:**
  - `resolveProfileModel` (`src/lib/services/model-resolution.ts:12-26`, per the agent) falls back to `DEFAULT_AI_MODEL_ID` on a null model or a failed read. It is used by `/api/ai/proposals`, `/page-text` and `/word-fill`.
  - `generate.astro:25-28` maps a failed read to level `null`.

  Those pages treat the profile as optional. `/profile` is the one page where the read is **required**, because its whole job is to save over it.

### How SSR read failures are handled elsewhere

- **`/collection`:** the first page is required.
  - On failure it logs one JSON line `{event: "collection_page_failed", reason}` and sets `page = null` (`collection.astro:9-31`).
  - It then renders, instead of the island, a `role="alert"` box (`border-destructive/50 bg-destructive/10 text-destructive`) with a reload link (`collection.astro:44-52`).
- **`/dashboard`:** a failed queue read becomes `{status: "error"}` and logs `dashboard_queue_failed` (`dashboard.astro:14-29`). The view shows an inline `text-destructive` message (`DashboardView.astro:38-40`).
- **`/profile`:** the only page of these three that turns a failed required read into a normal-looking state with no log (`profile.astro:14-18`).

### Shared helpers to reuse

All of these are in `src/components/collection/shared.tsx`:

- `inputClass` (`:12-13`) carries `focus-visible:ring-3 focus-visible:ring-ring/50`, the disabled styles and `aria-invalid`. It is the same role set as `Input`.
- `optionClass` (`:15`) is `bg-popover text-popover-foreground`.
- `requestJson` (`:24-59`) returns `{ok:false, status, message}`; `status` is `null` on a network failure.
- `Spinner` (`:90-92`) uses `border-current`.
- `ErrorBox` (`:94-118`) shows a retry button only when `onRetry` is passed.
- `canRetry(status)` (`src/lib/utils.ts:14-16`) is true for `null`, 500, 502 and 504.

`requestJson` matches `postProfile` except that it returns `status`, so switching to it lets the profile form follow the `canRetry` rule (`AGENTS.md:59`). The `isProfile` guard (`ProfileForm.tsx:23-25`) has no copy in `shared.tsx`.

### 7-state matrix (what the view can show today)

| State         | Where it occurs now                                                                      | Note for the plan                                      |
| ------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| default       | Form with the saved values                                                               | —                                                      |
| hover         | Save button; native selects have no hover style                                          | Show with a static class on the sink                   |
| focus-visible | Save button has a ring; the selects have none (`ProfileForm.tsx:19`)                     | Fixed by importing `inputClass`                        |
| disabled      | Both selects and the button while saving (`:91,116,135`)                                 | —                                                      |
| error         | Save failure box (`:152-160`); the read-failure state does not exist yet (C3)            | Two error states: save and load                        |
| empty         | Both fields `null`: "Nie ustawiono" / "Domyślny (…)" (`:98-100,123-125`)                 | Real "not set yet" profile, distinct from load failure |
| loading       | Spinner in the button while saving (`:136-137`); no page loading state (read during SSR) | Page loading N/A, as on dashboard                      |

There is also a success state, "Zapisano" (`:144-149`), which currently uses `text-green-300` and should use `text-success`. It and the saving state are internal island state, so the sink needs a way to render them. The precedent is to export a sub-component or add a dev-only wrapper island, with no test-only props (`context/archive/2026-12-08-add-word-ui-contract/plan.md:28`).

### Guard and rule wiring (precedent)

- Append the view files, the dev page and any dev wrapper to `FILES` (`check-ui-literals.mjs:7-31`), and update the header comment (`:1`).
- Add the same paths to the **single** lint-staged brace glob (`package.json:74`). Several keys run the guard several times and race eslint `--fix` (dashboard impl-review F4, per the archive agent).
- In AGENTS.md, extend the Kitchen sink bullet and the guard wording (`AGENTS.md:56`), above the managed 10x-cli block (`AGENTS.md:66`).
- Kitchen-sink guard: `const enabled = import.meta.env.DEV; if (!enabled) Astro.response.status = 404;`, with no frontmatter `return` (`src/pages/dev/dashboard-states.astro:8-14`).

## Code References

- `src/pages/profile.astro:11-19` - silent fallback to an all-null profile on a failed read
- `src/pages/profile.astro:23-33` - glass card, gradient heading, palette back link, island mount
- `src/components/profile/ProfileForm.tsx:18-21` - local `inputClass`/`optionClass`/`primaryClass`
- `src/components/profile/ProfileForm.tsx:27-54` - `postProfile`, a copy of `requestJson`
- `src/components/profile/ProfileForm.tsx:135-160` - Button override, hand-built spinner, success text, error box
- `src/components/collection/shared.tsx:12-15,24-59,90-118` - token helpers to import
- `src/components/ui/button.tsx:8` - focus ring in the Button base classes
- `src/lib/services/profiles.service.ts:42-48` - `getProfile` throws on a store error
- `src/pages/api/profile.ts:13-17,33-75` - full-replace POST and its error statuses
- `src/pages/collection.astro:9-31,44-52` - required-read failure pattern (log + alert + reload link)
- `src/lib/utils.ts:14-16` - `canRetry`
- `scripts/check-ui-literals.mjs:7-38` - guard `FILES` and regex
- `package.json:74` - lint-staged guard glob
- `AGENTS.md:50-59` - UI contract block

## Architecture Insights

- The contract is the same across the five archived `*-ui-contract` changes:
  - role classes from `global.css`;
  - `ui/` components and `buttonVariants`;
  - island helpers from `shared.tsx`;
  - a dev-only `/dev/<view>-states` sink;
  - a fixed-file guard;
  - one AGENTS.md line.

  `/profile` needs no new token or component: every role it uses already exists.

- `shared.tsx` lives under `collection/` but is already the cross-view helper module (header comment `shared.tsx:1`; AGENTS.md `:55`). Importing it from `profile/` follows existing practice and does not mean the file has to move.
- The read-failure fix (C3) is behaviour, not styling. It is in scope because the `/10x-ui` brief lists "accidental architecture" as a charge, and the collection and dashboard changes fixed the same class of problem.

## Historical Context (from prior changes)

- `context/archive/2026-12-06-collection-ui-contract/plan.md:33,94` - native `<select>` kept with `inputClass`; no shadcn/Radix select; `optionClass` for the dark `<option>`. Supported, and still current in `shared.tsx:12-15`.
- `context/archive/2026-12-08-add-word-ui-contract/plan.md:27-29` - no `bg-*`/`text-*`/`border-*` in a `Button` `className`; dev wrapper or exported sub-component rather than test-only props; `focus-visible:ring-3` rather than `ring-[3px]`. Supported.
- `context/archive/2026-12-06-dashboard-ui-contract/plan.md:179-189` - a failed SSR read becomes an explicit error state plus a log line. Supported in `dashboard.astro:14-29`.
- Impl-review findings to avoid next time (per the archive agent; anchors in each change's `reviews/`):
  - duplicate ids when an island renders twice on a sink; use `useId()`. The profile selects use fixed `id="profile-level"`/`"profile-model"` (`ProfileForm.tsx:89,114`), which would collide if the form is rendered more than once on the sink;
  - focus ring clipped by `overflow-hidden`;
  - a sink that hits the real API when signed in must say so;
  - manual checks ticked without evidence;
  - tooling files mixed into a phase commit (also in `context/foundation/lessons.md`).

## Related Research

- `context/archive/2026-12-08-landing-ui-contract/research.md`
- `context/archive/2026-12-08-add-word-ui-contract/research.md`
- `context/archive/2026-12-06-collection-ui-contract/research.md`

## Open Questions (decisions for /10x-plan)

1. **Read-failure UI (C3).**
   - Option (a): replace the form with a `role="alert"` box and a reload link, as `/collection` does.
   - Option (b): show the form disabled with an error.

   Either way, the page should log a `profile_page_failed` line and never mount an editable form seeded with fake nulls. (a) matches precedent and removes the overwrite path entirely.

2. **No-client branch.** Should it be the same error (as `/collection` treats it), or left alone as unreachable behind middleware?
3. **Retry on a save error.** Should the form pass `onRetry` to `ErrorBox` when `canRetry(status)`, as AGENTS.md `:59` asks of island requests? This needs `requestJson`'s `status`.
4. **Where `isProfile` lives.** Keep it local, or move it next to the other guards in `shared.tsx`?
5. **Sink rendering of internal states.** Saving and saved are internal state, so the sink needs either an exported `SavedMessage`-style piece or a dev wrapper. If the form renders more than once, its ids must come from `useId()`.
6. **Heading.** Drop the gradient for `text-foreground`, as `generate.astro:37` did. This is a visual choice, but the gradient has no token form under the contract.

Not checked:

- the `profiles` table schema, RLS and migrations;
- tests touching the profile;
- the full bodies of `word-fill.ts` and `page-text.ts`;
- runtime behaviour. No build or browser run was done: the answers come from source.
