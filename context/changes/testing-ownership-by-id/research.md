---
date: 2026-12-26T21:56:35Z
researcher: Claude (Opus 5.5) for Rafal A
git_commit: 5f63ba8
branch: master
repository: lexio
topic: "Test rollout Phase 3 — ownership by id (Risk #4)"
tags: [research, testing, rls, ownership, security-invoker, check-rls, flashcards, review_states, flashcard_tags]
status: complete
last_updated: 2026-12-26
last_updated_by: Claude (Opus 5.5)
---

# Research: Test rollout Phase 3 — ownership by id (Risk #4)

**Date**: 2026-12-26T21:56:35Z
**Researcher**: Claude (Opus 5.5) for Rafal A
**Git Commit**: 5f63ba8 (working tree has uncommitted `context/` edits only)
**Branch**: master
**Repository**: lexio

## Research Question

Ground Phase 3 of `context/foundation/test-plan.md` §3 ("Ownership by id"), Risk #4: a signed-in user reads, edits,
deletes, rates or marks "Opanowane" another user's card by passing its id to an endpoint or database function.
Verify (not accept) the §2 guidance: "user B gets a denial or empty result (never A's data) for every id-based
operation on A's card, and A's data is unchanged"; challenge "RLS on tables covers everything" (check the security
mode of the id-taking DB functions); avoid testing only the signed-out user.

## Summary

1. **The ownership boundary is entirely in Postgres, not in the API routes.** All 6 id-taking route files under
   `src/pages/api/` pass the id straight to the service layer with a client built from the caller's cookies and the
   anon key (`src/lib/supabase.ts:6-10`); none of them compares the id with `locals.user` beyond the 401 check. No
   service-role / secret-key client exists anywhere in `src/`, `scripts/` or `tests/` (searched for `service_role`,
   `SERVICE_ROLE`, `serviceRole`, `SUPABASE_SECRET`). So the `src/pages/api` churn cited as §2 evidence is likelihood
   signal only — the failure would live in `supabase/migrations/`.
2. **"RLS on tables covers everything" holds today, but only because of three layers, each a single migration away
   from breaking.** (a) All 4 id-taking RPCs the routes call — `add_flashcard_tag`, `record_review`,
   `set_flashcard_mastered`, `review_queue` — are `security invoker`, as are every other function in
   `supabase/migrations/` (12 `security invoker` declarations, 0 `security definer`). (b) Each of the 3 writing RPCs
   starts with an RLS-filtered visibility check that raises `P0002` for a card the caller cannot see. (c) Composite
   ownership foreign keys `(flashcard_id, user_id) → flashcards(id, user_id)` on `flashcard_tags`, `review_states` and
   `review_log` reject a row that points at another user's card even when the RLS `with check` passes (the inserted
   `user_id` defaults to the caller). The real regression to guard is a future `security definer` function, a
   dropped visibility check, or a route switched to an admin client — not a missing table policy.
3. **Most of the risk is already covered at the DB layer and runs in CI.** `scripts/check-rls.mjs` (`npm run
check:rls`, run in `.github/workflows/ci.yml:55` on a from-zero local Supabase) has two-user steps for: select /
   update / delete of A's card by id, linking across users, `add_flashcard_tag` on A's card (`P0002`, nothing
   written), delete of A's tag link, `record_review` and `set_flashcard_mastered` on A's card (`P0002`, counts and
   state row unchanged), `review_queue` with A's tag id (empty), and direct insert/update of A's `review_states` /
   `review_log`. Several also assert A's data unchanged afterwards.
4. **Gaps that remain (each a cheap addition):**
   - `set_flashcard_mastered` by B on A's card is checked only for a card **with** a state row (`rvDueId`,
     `scripts/check-rls.mjs:1075`); the no-row branch (insert path, `20261113200854_review_session.sql:342-351`) and
     un-mastering (`p_mastered = false`) on A's mastered card are not checked.
   - B's `update` / `delete` of A's **tag** rows by id is not checked (only flashcards, links and review tables).
     Deleting a tag cascades its links (`20261110210825_flashcard_data_contract.sql:47-48`), so this would strip A's
     card tags.
   - Nothing checks "**no public function is `security definer`**" — the one structural guarantee that keeps every RPC
     under RLS. Today this is true by inspection only.
   - No test exercises the app's own path (route → service → RPC) as user B; the existing checks call PostgREST / RPC
     directly. The service mapping `P0002` / no row → `FlashcardNotFoundError` is unit-tested with stubs
     (`src/lib/services/review.service.test.ts:162-164`, `:200-202`; `src/lib/services/flashcards.service.test.ts:231-233`).
   - No check that B's response for A's id is **indistinguishable from a random, non-existent id** (no existence
     oracle). Code reading says both give the same error, but nothing pins it.
5. **Correction to §2 guidance.** "Denial or empty result" is not exact for one operation: removing a tag link by id
   (`DELETE /api/flashcards/:id/tags/:tagId`) returns `204` for any visible-or-not link by design
   (`src/pages/api/flashcards/[id]/tags/[tagId].ts:19`, `:37-39`), so for that operation the oracle is "silent no-op,
   A's link still present". Cheapest useful layer: **extend the DB integration layer** (either more `check-rls`
   steps or a new `tests/db/ownership.test.ts` on the existing harness). An HTTP-route test layer is not needed for
   this risk — the routes contain no ownership logic.

## Detailed Findings

### Id-taking entry points (API routes)

Inspected set: every file under `src/pages/api/` (17 files). The ones that take a card or tag id from the caller:

| Route                                                                                                               | Id source          | Service → DB call                                                                                                                                                   | B's outcome on A's id (from code path)                                                         |
| ------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `PATCH /api/flashcards/:id` ([`[id].ts:33-89`](src/pages/api/flashcards/[id].ts))                                   | path               | `updateFlashcard` → `from("flashcards").update(...).eq("id")` or, with an empty change set, `.select().eq("id")` (`src/lib/services/flashcards.service.ts:229-232`) | RLS hides the row → `null` → `FlashcardNotFoundError` (`:240-242`) → 404                       |
| `DELETE /api/flashcards/:id` (`[id].ts:92-123`)                                                                     | path               | `deleteFlashcard` → `.delete().eq("id").select("id")` (`flashcards.service.ts:248`)                                                                                 | 0 rows → `FlashcardNotFoundError` (`:251-253`) → 404                                           |
| `PUT /api/flashcards/:id/mastered` ([`mastered.ts:31-84`](src/pages/api/flashcards/[id]/mastered.ts))               | path               | `setMastered` → `rpc("set_flashcard_mastered")` (`src/lib/services/review.service.ts:135`)                                                                          | `P0002` → `FlashcardNotFoundError` (`review.service.ts:34-36`) → 404                           |
| `POST /api/flashcards/:id/tags` ([`tags/index.ts:31-87`](src/pages/api/flashcards/[id]/tags/index.ts))              | path               | `addFlashcardTag` → `rpc("add_flashcard_tag")` (`flashcards.service.ts:266`)                                                                                        | `P0002` → `FlashcardNotFoundError` (`:270-271`) → 404                                          |
| `DELETE /api/flashcards/:id/tags/:tagId` ([`tags/[tagId].ts:20-47`](src/pages/api/flashcards/[id]/tags/[tagId].ts)) | path (two ids)     | `removeFlashcardTag` → `from("flashcard_tags").delete().eq(...).eq(...)` (`flashcards.service.ts:288`)                                                              | 0 rows, no error → 204 by design ("A link that is already gone is a 204 too", `[tagId].ts:19`) |
| `POST /api/review/rate` ([`rate.ts:29-80`](src/pages/api/review/rate.ts))                                           | body `flashcardId` | `rateCard` → read `review_states` (RLS → `null`) then `rpc("record_review", p_expected_reps: null)` (`review.service.ts:104-122`)                                   | `P0002` from the visibility check → 404                                                        |
| `POST /api/review/session` ([`session.ts:29-73`](src/pages/api/review/session.ts))                                  | body `tagId`       | `loadReviewQueue` → `rpc("review_queue", p_tag_id)` (`review.service.ts:83`)                                                                                        | empty list ("An unknown or another user's tag gives an empty list", `session.ts:27`)           |

Every one of these routes builds its client with `createClient(request.headers, cookies)` (e.g. `[id].ts:65`,
`mastered.ts:63`, `rate.ts:55`), which is `createServerClient(SUPABASE_URL, SUPABASE_KEY, …)` with the request cookies
(`src/lib/supabase.ts:6-10`) — the caller's own JWT, so RLS applies. No route reads a card or tag by id on a page:
the only bracketed page paths are the API routes above (`find src/pages -name "*[*"`), and the only other
`searchParams` reads are auth flags and `offset` paging (`src/pages/api/flashcards/index.ts:27`).

Not an id-based operation on A's card (out of scope, already isolated): list endpoints (`listFlashcards`,
`listTags`, `suggestTags` — RLS-filtered selects), `save_flashcard` / `accept_proposal_set` (take words, not ids),
`proposal_outcome_stats` (no id; also filters `po.user_id = auth.uid()`,
`20261114223000_outcome_stats_user_filter.sql:19`), `/api/profile` (keyed on `auth.uid()`).

Note: the DB is also reachable without the app — any signed-in user can call PostgREST with the public anon key and
their own JWT. So the DB-layer checks are the ones that protect against both the app path and a hand-crafted request.

### DB functions: security mode and visibility checks

- All 12 function declarations in `supabase/migrations/` are `security invoker` with `set search_path = ''`
  (grep of `security definer|security invoker` over the folder: 12 invoker, 0 definer). The id-taking ones:
  `add_flashcard_tag` (`20261111214624_flashcard_tag_edit.sql:15-23`), `review_queue`
  (`20261113200854_review_session.sql:167-185`), `record_review` (`:243-252`), `set_flashcard_mastered` (`:317-325`).
- Execute is revoked from `public, anon` and granted to `authenticated` for each (e.g. `flashcard_tag_edit.sql:82-83`,
  `review_session.sql:230-231`, `:306-307`, `:355-356`), so the signed-out caller is rejected before any body runs —
  which is why testing only the signed-out user (the §2 anti-pattern) would prove nothing about ownership.
- Visibility check, the same line in the 3 writing RPCs: `perform 1 from public.flashcards f where f.id =
p_flashcard_id; if not found then raise … using errcode = 'P0002'` (`flashcard_tag_edit.sql:37-40`,
  `review_session.sql:264-267`, `:337-340`). Under `security invoker` the select is RLS-filtered, so another user's
  card is "not found".
- What happens if that check were removed (inference from the code, not run): `record_review` with
  `p_expected_reps = null` would insert a `review_states` row with `user_id` defaulting to B and fail the composite FK
  (`23503` → service `FlashcardStoreError` → 500, not 404); with a non-null `p_expected_reps` the update is
  RLS-filtered to 0 rows → `40001` → 409. `set_flashcard_mastered` would hit either the FK (no row) or `on conflict
(flashcard_id) do update` against A's row (`review_session.sql:350`), which RLS would refuse. So A's data would still
  be safe, but B would get a different status than for a random id — an **existence oracle**. A test that asserts B
  gets exactly the same error as for a random uuid catches the dropped check; a test that asserts "A unchanged" alone
  does not.
- `review_queue` has no visibility check; it relies on RLS on `flashcards`, `review_states` and `flashcard_tags`
  inside a `security invoker` body (`review_session.sql:164`, `:192-215`). A `security definer` rewrite would leak A's
  cards for A's tag id. Existing check covers this (`scripts/check-rls.mjs:1089-1097`).

### Table policies and composite foreign keys

- RLS is enabled on `flashcards`, `tags`, `flashcard_tags` (`20261110210825_flashcard_data_contract.sql:80-82`),
  `proposal_outcomes` (`20261110224353_proposal_outcomes.sql:38`), `profiles` (`20261111144401_profiles.sql:22`),
  `review_states`, `review_log` (`20261113200854_review_session.sql:62-63`). Every policy in these files is
  `user_id = (select auth.uid())`.
- Policy gaps are deliberate and narrow the attack surface: `flashcard_tags` has select/insert/delete only
  (`data_contract.sql:119-129`); `review_states` has no delete policy and `review_log` is select/insert only
  (`review_session.sql:58-60` comment, `:65-84`).
- Composite ownership FKs: `flashcard_tags (flashcard_id, user_id)` and `(tag_id, user_id)`
  (`data_contract.sql:38-49`), `review_states (flashcard_id, user_id)` (`review_session.sql:27-28`),
  `review_log (flashcard_id, user_id)` (`:50-51`). These are what stop B from inserting a link / state row that points
  at A's card while carrying B's own `user_id` — RLS `with check` alone would allow that row.
- `review_states.flashcard_id` is the primary key on its own (`review_session.sql:14`), not `(flashcard_id,
user_id)`. Harmless today because the composite FK forces the row's `user_id` to be the card owner's.

### Existing tests and checks

- `scripts/check-rls.mjs` (1286 lines, script with PASS/FAIL steps, anon-key clients, two signed-up users). Runs in CI
  (`.github/workflows/ci.yml:55`) right before `npm run test:db` (`:59`). Two-user steps relevant to Risk #4:
  - `:181` B select A's card by id → 0 rows; `:187` B update → 0 rows; `:197` B delete → 0 rows; `:203` A's card
    intact afterwards.
  - `:220` / `:225` B links A's card to B's tag / B's card to A's tag → rejected.
  - `:672` B `add_flashcard_tag` on A's card → `P0002`, A's and B's write counts unchanged, A's tag names unchanged.
  - `:717` B delete A's tag link → 0 rows, link still present.
  - `:751` B update/delete A's collection card → 0 rows, content unchanged.
  - `:1060` B select of A's `review_states` / `review_log` → nothing.
  - `:1069` B `record_review` on A's new card and on A's reviewed card, and `set_flashcard_mastered(true)` on A's
    reviewed card → `P0002`, counts and A's state row unchanged.
  - `:1089` B `review_queue` general and with A's tag id → no A cards, tag queue empty.
  - `:1099` B direct insert (with own and with A's `user_id`) and update of A's `review_states`, insert into
    `review_log` → rejected / 0 rows, A's `reps` unchanged.
- `tests/db/` (Vitest, `npm run test:db`): no two-user test. `tests/db/review-queue.test.ts:171-175` covers "a tag id
  the user does not have returns an empty list" for a random id (single user), not for another user's tag.
- Service unit tests map the denial codes: `review.service.test.ts:162-164`, `:200-202`,
  `flashcards.service.test.ts:231-233` (stub clients).
- No test hits an Astro route handler.

### Oracle sources

- PRD NFR: "A user never sees another user's flashcards, tags or statistics." (`context/foundation/prd.md:133`)
- PRD Access Control: each user sees and edits only their own flashcards, tags, sets and statistics; no user can see
  another user's data (`prd.md:149`).
- The PRD does not name HTTP statuses. Route-level statuses (404 for a missing card, 204 for an already-gone link) come
  from the route doc comments, i.e. the app's own contract, not the PRD. A source-derived oracle that does not lean on
  implementation: **B's result for A's id must equal B's result for a random uuid that no one owns** ("never sees"
  includes "cannot tell it exists"), and A's rows read back by A must equal their pre-attack values.

## Code References

- `src/lib/supabase.ts:6-10` — the only Supabase client factory in `src/`; cookie session + anon key.
- `src/pages/api/flashcards/[id].ts:33-123` — PATCH / DELETE by path id.
- `src/pages/api/flashcards/[id]/mastered.ts:31-84` — PUT mastered by path id.
- `src/pages/api/flashcards/[id]/tags/index.ts:31-87`, `src/pages/api/flashcards/[id]/tags/[tagId].ts:20-47` — tag add / remove.
- `src/pages/api/review/rate.ts:29-80`, `src/pages/api/review/session.ts:29-73` — ids in the body.
- `src/lib/services/flashcards.service.ts:217-292` — update / delete / tag add / tag remove.
- `src/lib/services/review.service.ts:33-41`, `:98-142` — error mapping, `rateCard`, `setMastered`.
- `supabase/migrations/20261110210825_flashcard_data_contract.sql:38-49`, `:80-129` — composite FKs, policies.
- `supabase/migrations/20261111214624_flashcard_tag_edit.sql:15-83` — `add_flashcard_tag`, check at `:37-40`.
- `supabase/migrations/20261113200854_review_session.sql:13-84`, `:167-356` — review tables, policies, 3 RPCs.
- `scripts/check-rls.mjs:171-230`, `:672-765`, `:1060-1145` — existing two-user checks.
- `.github/workflows/ci.yml:55`, `:59` — `check:rls` and `test:db` in CI.

## Architecture Insights

- Ownership is enforced as **defence in depth inside Postgres**: RLS per operation + invoker-only functions +
  RLS-filtered visibility checks in writing RPCs + composite ownership FKs. Routes and services are thin pass-throughs.
  The test that protects this risk must therefore run against a real DB (the cheapest layer that does not lie); a stub
  client would only echo what the stub returns.
- The one property that makes the whole design hold — "no function bypasses RLS" — is not asserted anywhere. A
  structural check (no `security definer` in `public`) is the cheapest test with the biggest blast radius. It needs
  either catalog access (`pg_proc.prosecdef`), which the anon-key harness does not have, or a static scan of
  `supabase/migrations/*.sql`; which of the two is a plan decision.
- Phase 2 set the precedent of leaving `check-rls` steps in place and covering only gaps in `tests/db/`
  (`context/foundation/test-plan.md` §6.5, Phase 2 notes). §4 says `check:rls` is "extended by Phase 3".

## Historical Context (from prior changes)

- `context/archive/2026-11-10-flashcard-data-contract/` — introduced the composite FKs and per-operation policies;
  migration header states isolation is enforced "by Postgres itself" (`data_contract.sql:1-4`). Supported by current code.
- `context/archive/2026-11-11-collection-edit-and-tags/` — added `add_flashcard_tag` with the `P0002` visibility check
  and the cross-user check-rls steps at `:672`, `:717`, `:751`. Supported.
- `context/archive/2026-11-13-spaced-review-session/` — added the review tables and RPCs plus check-rls steps
  `:1060-1145`. Supported; the gap (mastered on a no-row card / un-master by B) is not mentioned there.
- `context/foundation/test-plan.md` §6.5 Phase 2 — "Left in place: the check-rls S-06 steps …; the DB suite covers only
  the gaps." Supported.

## Related Research

- `context/changes/testing-sql-data-contract/research.md` — harness and CI wiring for `tests/db/`.
- `context/changes/testing-review-queue-scheduling/research.md` — review RPC behaviour (single user).

## Open Questions

1. **Where the new checks live**: extend `scripts/check-rls.mjs` (where all existing two-user steps are; §4 says
   "extended by Phase 3") or start `tests/db/ownership.test.ts` on the Vitest harness (structured, cookbook §6.4 can
   point at it). Plan decision; both run in the same CI job.
2. **`security definer` guard**: static scan of migrations (cheap, no DB access, but misses functions created outside
   migrations) vs catalog query (needs a DB connection string the anon-key harness does not use). Plan decision.
3. **App-path test**: is one B-vs-A pass through the service layer (`updateFlashcard`, `setMastered`, `rateCard`, …
   with B's client) worth adding to prove the 404 mapping end to end, or do the existing unit tests + DB checks
   suffice? Research view: one parametrised pass is cheap and closes the "same result as a random id" property at the
   level the user sees.
4. **Status oracle for tag-link removal**: the 204 no-op for another user's link is the route's documented contract;
   confirm it is acceptable (it is indistinguishable from "already gone", so it leaks nothing).
