# Profile UI contract Implementation Plan

## Overview

This plan moves `/profile` (`src/pages/profile.astro` and `src/components/profile/ProfileForm.tsx`) onto the existing design-system contract:

- role tokens;
- `ui/` components and `buttonVariants`;
- the token-based island helpers in `shared.tsx`.

It also closes a data-loss path: today a failed profile read shows an editable form seeded with nulls. Finally, it gives `/profile` the same coverage as the five cleaned views: a dev-only states page, the literal guard and one AGENTS.md line.

## Current State Analysis

See `research.md`. In short:

- **Hard-coded values:** the guard's regex finds 6 matches on 3 lines in `profile.astro` (`:24,26,29`). It finds 16 matches on 8 lines in `ProfileForm.tsx` (`:19,20,21,85,110,137,145,154`). The view uses 0 role-token classes.
- **Local copies:** `ProfileForm.tsx` keeps its own `inputClass`/`optionClass` (`:18-20`), spinner (`:137`), error box (`:152-160`) and `postProfile` (`:27-54`). Each duplicates something in `src/components/collection/shared.tsx` (`:12-15`, `:90-92`, `:94-118`, `:24-59`).
- **Button override:** `primaryClass` (`:21`) puts colours on a `Button` `className`.
- **No focus ring on the selects:** the local `inputClass` uses `focus:outline-none` with no ring.
- **Silent read failure:** `profile.astro:11-19` turns a failed `getProfile` into `{cefrLevel: null, aiModel: null}`. `getProfile` throws on a store error (`profiles.service.ts:42-46`), and `POST /api/profile` replaces both fields (`api/profile.ts:13-17`). So "Zapisz" from that state erases the user's real settings.
- **No contract coverage:** there is no `/dev/profile-states`, no entry in `scripts/check-ui-literals.mjs:7-31` or in `package.json:74`, and no mention in `AGENTS.md:56`.

## Desired End State

**On a normal load, `/profile` looks like the sibling cleaned pages:**

- a `bg-card` card;
- a `text-foreground` heading;
- a ghost back link;
- native selects with `inputClass` and the shared focus ring;
- a default-variant Save button;
- `text-success` for "Zapisano";
- the shared `ErrorBox`, with a retry button only when `canRetry(status)`.

**When the read fails, or there is no Supabase client:**

- the page logs one `{event: "profile_page_failed", reason}` line;
- it shows a `role="alert"` box with a reload link instead of the form;
- no form is mounted, so nothing can be saved over the real settings.

**`/dev/profile-states` (dev only, 404 elsewhere)** shows every cell of the state matrix. The guard covers the profile files. AGENTS.md names the new sink.

How to check it:

- `npm run check:ui-literals` passes over 27 files;
- the screenshots in the manual steps;
- the read-failure check in 1.6.

### Key Discoveries:

- `requestJson` (`shared.tsx:24-59`) behaves like `postProfile` but also returns `status`, which `canRetry` (`src/lib/utils.ts:14-16`) needs.
- `/collection` already implements the required-read failure pattern: a log line, then an alert with a reload link (`collection.astro:9-31`, `:44-52`).
- The sibling page frame is the card plus `text-foreground` heading plus a ghost back link (`generate.astro:35-44`).
- tailwind-merge lets a `Button` `className` override the variant's colours. Only layout classes may go there (`context/archive/2026-12-08-add-word-ui-contract/plan.md:27`).
- The guard flags `ring-[3px]`. Write `focus-visible:ring-3` in guarded files instead.
- The sink must not get test-only props. Expose internal states through an exported sub-component (`add-word-ui-contract/plan.md:28`). Fixed ids collide when an island renders twice, so use `useId()`.

## What We're NOT Doing

- No new tokens, palette or `shadcn init`, and no shadcn/Radix `select`: the native `<select>` stays, as decided in collection-ui-contract.
- No change to `POST /api/profile`, `profiles.service.ts` or the full-replace semantics. The fix is that the client never posts after a failed read.
- No move of `shared.tsx` out of `collection/`.
- `isProfile` stays local in `ProfileForm.tsx`, since it has a single consumer.
- No unit or E2E tests: test strategy belongs to Module 3. The smoke script has no profile case today, and none is added.
- No changes to `/generate` or the AI endpoints, which treat the profile as optional.

## Implementation Approach

The two phases follow landing-ui-contract:

1. Make the live view correct, behaviour fix included.
2. Add the states page, the guard and the rule, so the contract stays enforced.

Phase 1 already makes the view pass the guard's regex. Phase 2 only wires the guard up.

## Critical Implementation Details

- **State sequencing:** the read-failure branch must not mount `ProfileForm` at all. Do not render it disabled and do not pass a flag to it. The point is that no code path can POST after a failed read.
- **No-client branch:** this branch (`profile.astro:13`) gets the same alert as a failed read, matching `/collection`. Middleware normally redirects before it is reached, so this is a safety net, not a new UX.

## Phase 1: View on tokens and safe read

### Overview

`/profile` renders on role tokens and shared helpers, and a failed read can no longer reach the form.

### Changes Required:

#### 1. Load-error component

**File**: `src/components/profile/ProfileLoadError.astro` (new)

**Intent**: This is the alert shown instead of the form when the profile cannot be read. It is a component so that the page and the sink render the same markup.

**Contract**:

- no props;
- a `role="alert"` box with `border-destructive/50 bg-destructive/10 text-destructive` (as `collection.astro:47-48`);
- the text "Nie udało się wczytać profilu.";
- a link to `/profile` styled with `buttonVariants({ variant: "link", size: "sm" })`.

#### 2. Page frame and read

**File**: `src/pages/profile.astro`

**Intent**:

- Replace the glass card, gradient heading and palette back link with the sibling frame.
- Turn a failed or impossible read into the load-error state instead of a fake empty profile.

**Contract**:

- `profile: Profile | null`.
- No client → `null`.
- A `getProfile` rejection logs `{event: "profile_page_failed", reason}`, with the same `console.log(JSON.stringify(...))` and eslint comment as `collection.astro:17-25`, and yields `null`.
- The card is `bg-card text-card-foreground border-border rounded-2xl border` (keep `max-w-xl`).
- The `<h1>` is `text-foreground text-2xl font-bold`.
- The back link uses `buttonVariants({ variant: "ghost", size: "sm" })`.
- The body renders `ProfileForm` when `profile` is set, else `<ProfileLoadError />`.
- Update the frontmatter comment to say the read is required.

#### 3. Form on shared helpers

**File**: `src/components/profile/ProfileForm.tsx`

**Intent**: Remove the local copies and the Button override, so the form inherits the tokens, the focus ring and the retry rule.

**Contract**:

- Delete the local `inputClass`, `optionClass`, `primaryClass`, `NETWORK_ERROR` and `postProfile`.
- Import `inputClass`, `optionClass`, `Spinner`, `ErrorBox` and `requestJson` from `@/components/collection/shared`, and `canRetry` from `@/lib/utils`.
- Save with `requestJson("/api/profile", "POST", { cefrLevel, aiModel }, isProfile)`.
- The `Status` error variant carries `status: number | null`.
- Labels use `text-muted-foreground` (keep `block text-sm font-medium`).
- `Button` has no `className` colours (default variant).
- The saving icon is `<Spinner />`.
- "Zapisano" uses `text-success`.
- Errors render `ErrorBox` with `onRetry={save}` only when `canRetry(status)`, and `retryDisabled` while saving.

### Success Criteria:

#### Automated Verification:

- The guard's regex finds 0 matches in `src/pages/profile.astro`, `src/components/profile/ProfileForm.tsx` and `src/components/profile/ProfileLoadError.astro`.
- `ProfileForm.tsx` defines no `inputClass`, `optionClass`, `primaryClass` or `fetch(` (grep).
- `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass.

#### Manual Verification:

- Screenshot of `/profile` signed in, at desktop and 375 px: card, heading and back link match `/generate`; both selects and the Save button look right; there is no horizontal scroll.
- Keyboard Tab through the back link, both selects and Save: a focus ring is fully visible on each.
- Save works: the change persists after a reload and "Zapisano" shows in the success colour.
- Read failure: with the profile read forced to fail (for example by temporarily throwing in `getProfile`, or with local Supabase stopped after sign-in), `/profile` shows the alert and the reload link, no form, and one `profile_page_failed` log line. Revert the forced failure afterwards.

**Implementation Note**: After completing this phase and all automated verification passes, pause for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: States, guard and rule

### Overview

Every state of `/profile` is visible on a dev-only page. The guard and AGENTS.md keep the view on the contract.

### Changes Required:

#### 1. Sink-ready form

**File**: `src/components/profile/ProfileForm.tsx`

**Intent**: The sink needs to show the save states without test-only props, and two forms on one page must not share ids.

**Contract**:

- Export `SaveStatus({ status, onRetry })`. It renders the "Zapisano" message for `saved` and the `ErrorBox` for `error` (with retry per `canRetry`), and nothing otherwise. The form uses it in place of its inline markup.
- The select ids come from `useId()`, not `"profile-level"`/`"profile-model"`.

#### 2. Kitchen sink

**File**: `src/pages/dev/profile-states.astro` (new)

**Intent**: Provide the visual gate for the 7-state matrix plus the success and load-error states.

**Contract**:

- The dev guard is the one at `dev/dashboard-states.astro:8-14`: `import.meta.env.DEV`, else 404 with an empty body, and no frontmatter `return`.
- The page uses `Layout` + `bg-cosmic` and a matrix list "stan → gdzie pokazany / N/A z powodem".
- Sections:
  - (a) default: `ProfileForm` with a fixture profile `{ cefrLevel: "B1", aiModel: <first AI_MODELS id> }`;
  - (b) empty: `ProfileForm` with both fields `null`;
  - (c) hover and focus-visible: static classes on a Save `Button` and a native `<select>` with `inputClass`, plus `focusRing = "border-ring ring-ring/50 ring-3"`;
  - (d) disabled + loading: a disabled `Button` with `<Spinner />` and a disabled `<select>`;
  - (e) saved: `SaveStatus` with `{ name: "saved" }`;
  - (f) save error: `SaveStatus` with a retryable error (`status: null`) and a non-retryable one (`status: 400`);
  - (g) load error: `<ProfileLoadError />` inside the same card frame.
- Page loading is N/A (the read happens during SSR).
- A note on the page says that saving from (a)/(b) hits the real `/api/profile` when signed in.
- All copy is Polish, and the sample model label comes from `AI_MODELS`, not a literal.

#### 3. Guard

**Files**: `scripts/check-ui-literals.mjs`, `package.json`

**Intent**: Enforce the contract on the profile files.

**Contract**:

- Append `src/pages/profile.astro`, `src/components/profile/ProfileForm.tsx`, `src/components/profile/ProfileLoadError.astro` and `src/pages/dev/profile-states.astro` to `FILES` (23 → 27).
- Add "profile" to the header comment (`:1`).
- Add the same paths to the **single** lint-staged brace glob at `package.json:74`, not a new key.

#### 4. Rule

**File**: `AGENTS.md`

**Intent**: The next agent should know `/profile` is under the contract.

**Contract**:

- In "UI contract" `:56`, add `/dev/profile-states` to the kitchen-sink list and "profile" to the `check:ui-literals` wording.
- Optionally add a sentence to `:59`: a required SSR read that fails renders an alert with a reload link, never an editable empty form (`/collection`, `/profile`).
- Make the edit above the managed 10x-cli block (`:66`).

### Success Criteria:

#### Automated Verification:

- `npm run check:ui-literals` passes and covers 27 files.
- The guard fails on a temporary `text-green-300` in `ProfileForm.tsx` (check, then revert).
- Staging only `src/components/profile/ProfileForm.tsx` runs the guard once in lint-staged.
- `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass.
- `/dev/profile-states` returns 404 in the production preview.

#### Manual Verification:

- `/dev/profile-states` at desktop and 375 px: every cell of the matrix is shown or marked N/A with a reason, and the two forms do not share ids.
- The final `/profile` screenshot is unchanged compared with phase 1.

**Implementation Note**: After completing this phase and all automated verification passes, pause for manual confirmation from the human.

---

## Testing Strategy

### Unit Tests:

- None added (out of scope for this lesson). The existing `npm test` must stay green.

### Integration Tests:

- None added. `npm run smoke` has no profile case.

### Manual Testing Steps:

1. Sign in, open `/profile`, change both selects, save, reload: the values persist.
2. Force a read failure: the alert, no form, one log line.
3. Tab through the page: a visible ring on every control.
4. Open `/dev/profile-states` in dev and check each section against the matrix; check it returns 404 in `npm run preview`.

## Performance Considerations

None. The change removes code and adds no requests.

## Migration Notes

None. There is no data or schema change.

## References

- Research: `context/changes/profile-ui-contract/research.md`
- Read-failure pattern: `src/pages/collection.astro:9-31,44-52`
- Sibling frame: `src/pages/generate.astro:35-44`
- Prior plans: `context/archive/2026-12-08-landing-ui-contract/plan.md`, `context/archive/2026-12-08-add-word-ui-contract/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: View on tokens and safe read

#### Automated

- [x] 1.1 The guard's regex finds 0 matches in `profile.astro`, `ProfileForm.tsx` and `ProfileLoadError.astro` — 03787bb
- [x] 1.2 `ProfileForm.tsx` defines no `inputClass`, `optionClass`, `primaryClass` or `fetch(` — 03787bb
- [x] 1.3 `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass — 03787bb

#### Manual

- [x] 1.4 Screenshot of `/profile` at desktop and 375 px matches the sibling frame, no horizontal scroll — 03787bb
- [x] 1.5 Keyboard Tab through back link, both selects and Save: focus ring fully visible — 03787bb
- [x] 1.6 Save persists after reload and "Zapisano" shows in the success colour — 03787bb
- [x] 1.7 Forced read failure shows the alert with reload link, no form, one `profile_page_failed` log line — 03787bb

### Phase 2: States, guard and rule

#### Automated

- [x] 2.1 `npm run check:ui-literals` passes and covers 27 files — 006bdd6
- [x] 2.2 The guard fails on a temporary `text-green-300` in `ProfileForm.tsx` (check, then revert) — 006bdd6
- [x] 2.3 Staging only `ProfileForm.tsx` runs the guard once in lint-staged — 006bdd6
- [x] 2.4 `npm run lint`, `npx astro check`, `npm test` and `npm run build` pass — 006bdd6
- [x] 2.5 `/dev/profile-states` returns 404 in the production preview — 006bdd6

#### Manual

- [x] 2.6 `/dev/profile-states` at desktop and 375 px: every matrix cell shown or N/A with a reason, no duplicate ids — 006bdd6
- [x] 2.7 Final `/profile` screenshot unchanged compared with phase 1 — 006bdd6
