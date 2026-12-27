# Generation Guards Implementation Plan

## Overview

Rollout Phase 4 of `context/foundation/test-plan.md` (risks #5 and #7). We add tests proving that known words stay out of later lessons and that bad model output ends in a clear error. The research showed that some of those tests would fail today, so the plan also contains the small fixes they need.

## Current State Analysis

- Broken JSON and a wrong root already end in a 502. A response whose items are **all** malformed ends in a 200 with an empty list, and the UI says the AI found no words (`src/lib/ai/proposals.ts:132-155`, `src/components/lesson/LessonGenerator.tsx:238-241`).
- `finish_reason` is read only to describe an error that already happened (`src/lib/services/ai-generation.service.ts:110-123`). Valid JSON with `length`, `error` or `content_filter` is accepted.
- `dropped` mixes malformed items with repeated words and items past the 150 limit. The UI ignores it.
- When the known-words lookup fails, all proposals are shown and the response does not say so (`src/pages/api/ai/proposals.ts:45-62`).
- The steps after generation live in the route, which imports `astro:env/server`. `AGENTS.md` says modules under test must not import `astro:*`, so nothing tests them.
- No test runs `findKnownWordKeys` against real rows; `scripts/check-rls.mjs:1194-1231` runs its own copy of the query.

## Desired End State

- A response with only malformed items, or one that ended with `length`, `content_filter` or `error`, gives the existing 502 message and no proposals.
- A response with some malformed items shows the good ones and says how many were skipped.
- If the known-words lookup fails, the proposals are shown with a notice.
- `npm test` covers these rules with responses recorded from all three configured models. `npm run test:db` proves known-word skipping through the real service and database.

### Key Discoveries:

- `requestStructuredJson` is shared by lessons, word fill and scanned pages, so the end-reason check covers all three (`src/lib/services/ai-generation.service.ts:152`).
- A failed page request already stops a whole scan (`src/lib/pdf/scan.ts`, the `!result.ok` branch). A page with a rejected end reason will do the same, exactly as cut-off JSON does today.
- `generateProposals` accepts `fetchImpl`, so tests can feed full responses without mocking validation.
- `tests/db/support.ts` has every builder the database tests need.

## What We're NOT Doing

- No retry or fallback to another model when a response is rejected.
- No rejection of unknown or missing `finish_reason` values: only `length`, `content_filter` and `error` count as failed.
- No change to the prompt, the JSON schema sent to the model, token limits or the stored draft format.
- No matching of inflected forms ("wilting" / "wilt").
- No fix for two findings from the research: `give up` and `give  up` (two spaces) in one response count as different words, and a word containing both a quote and a comma is missed by the lookup.
- No browser tests and no tests of the Astro handler itself: the logic moves into a service, and the handler stays a thin wrapper.
- No Stryker: it is not installed. Each new guard gets a break-check instead (undo the guard, see the test fail, restore it).
- No migration, and no change to `scripts/check-rls.mjs`.

## Implementation Approach

Record first, so the tests use real response formats. Then fix the validation test-first. Then move the steps after generation into a service that takes its client and `fetch` as parameters; the same service is used by the unit tests (stub client) and the database tests (real client). Expected values are literals taken from the PRD, the test plan or a recording read by hand, never computed with production helpers.

## Critical Implementation Details

- **Counting malformed items**: `invalid` counts only items that fail `toValidProposal`. Repeated words and items after the 150 limit stay in `dropped` only, so the user is not warned about harmless removals.
- **Deploy order**: an open browser tab may talk to an older or newer server. New `meta` fields must be optional in the UI's type guard, as `skippedKnown` is.

## Phase 1: Recorded responses

### Overview

Capture one real OpenRouter response per configured model and save it for the tests.

### Changes Required:

#### 1. Recording script

**File**: `scripts/record-model-responses.mjs` (new), `package.json`

**Intent**: Make recordings repeatable, for example after a model switch, using exactly the request the app sends.

**Contract**:

- `npm run record:responses`; reads `OPENROUTER_API_KEY` from the environment or `.env`, and exits with a clear message if it is missing.
- For each model in `AI_MODELS` (or `MODELS`, a comma list) it calls the real `generateProposals` with a `fetchImpl` that forwards to `fetch` and keeps the response body. It must not build its own copy of the request.
- `src/lib` uses the `@/` alias, which plain Node does not resolve; the script needs a small resolve hook (`registerHooks` from `node:module`) or an equivalent without a new dependency.
- Writes the body unchanged, formatted as JSON, to `tests/fixtures/openrouter/<model id with "/" replaced by "__">.json`. It never writes request headers or the key.
- One model failing does not stop the others; the exit code is non-zero if any failed.

#### 2. Sample lesson

**File**: `scripts/fixtures/lesson-short.txt` (new)

**Intent**: Keep each recording cheap and small enough to read by hand.

**Contract**: 100–150 words of original text (not licensed lesson material) with several phrasal verbs.

#### 3. Recordings

**File**: `tests/fixtures/openrouter/*.json` (new, three files)

**Intent**: Real responses that later tests use as they are or damage on purpose.

**Contract**: One file per model in `AI_MODELS`, each with `choices[0].message.content` and `finish_reason`. Never edited by hand; damaged variants are made in test code.

### Success Criteria:

#### Automated Verification:

- Three recordings exist, one per configured model, and each parses as JSON
- No recording contains an API key or an `Authorization` header
- Lint and type check pass: `npm run lint` and `npx astro check`

#### Manual Verification:

- The user has agreed to the paid calls and the recording run used their OpenRouter key
- The user or reviewer has read each recording and confirmed it is a normal, complete answer

**Implementation Note**: The paid run needs the user's go-ahead. Pause after this phase for manual confirmation before Phase 2.

---

## Phase 2: Model output guard

### Overview

Bad output becomes an error, and malformed items get their own count. Suited to `/10x-tdd`; first failing test: "a response whose items are all malformed is rejected with `InvalidModelOutputError`".

### Changes Required:

#### 1. Item validation

**File**: `src/lib/ai/proposals.ts`, `src/lib/ai/proposals.test.ts`

**Intent**: Stop reporting an unusable response as "no words found", and make partial results visible to callers.

**Contract**:

- `parseProposals(raw): { proposals; dropped; invalid }`. `dropped` keeps its meaning; `invalid` is defined above.
- Throws `InvalidModelOutputError` when the list has items but none is valid. An empty list stays a success.
- Update the doc comments and the existing exact-match tests for the new field.

#### 2. End reason

**File**: `src/lib/services/ai-generation.service.ts`

**Intent**: Treat a response the provider marks as cut off, filtered or failed as a failure, even when its JSON is valid.

**Contract**:

- `requestStructuredJson` throws `UpstreamError` when `choices[0].finish_reason` is `length`, `content_filter` or `error`, or when `choices[0].error` is an object. The message includes the end reason and never the content.
- Any other value, or none, is accepted.
- `GenerationResult` gains `invalid: number`.

#### 3. Contract tests

**File**: `src/lib/services/ai-generation.contract.test.ts` (new)

**Intent**: Prove risk #7 on full recorded responses, replacing only `fetch`.

**Contract**:

- **Success, per model**: the recording yields proposals whose count and first word match literals read from the file by hand, with `invalid` 0.
- **Failure, one `it.each`** built by damaging a recording, each rejecting with the named error class:
  - content cut in the middle of an item, with `length`;
  - valid content with `length`, `content_filter` and `error`;
  - a choice-level `error`;
  - every item with renamed keys;
  - a list of items that are not objects;
  - content inside a code fence;
  - a root that is an array.
- **Partial**: a recording with the translation removed from exactly 2 items yields the original count minus 2 and `invalid` 2.
- **Edges**: an empty list resolves with 0 proposals; a missing `finish_reason` and an unknown value are accepted.
- `fillWord` and `transcribePage` each reject a valid answer that ended with `length`.

### Success Criteria:

#### Automated Verification:

- Unit and contract tests pass: `npm test`
- Lint and type check pass: `npm run lint` and `npx astro check`
- Break-check: removing the all-malformed rule and removing the end-reason check each turn at least one test red

#### Manual Verification:

- The literals in the success tests were checked against the recordings by a person

**Implementation Note**: Pause for manual confirmation before Phase 3.

---

## Phase 3: Service and notices

### Overview

Move the steps after generation into a testable service and tell the user about partial results.

### Changes Required:

#### 1. Lesson proposals service

**File**: `src/lib/services/lesson-proposals.service.ts` (new), `src/pages/api/ai/proposals.ts`

**Intent**: Make the order of steps and the lookup fallback testable without Astro. Behaviour stays the same apart from the new fields.

**Contract**:

- `generateLessonProposals({ text, model, apiKey, client, fetchImpl? })`, where `client` may be `null`. It runs `generateProposals`, then the known-words filter, then collection marking; `skipKnownWords` and `markInCollection` move here.
- Returns `proposals`, `dropped`, `invalid`, `skippedKnown`, `knownLookup`, `inCollectionLookup`, `model`, `durationMs` and `usage`. Generation errors pass through unchanged.
- `generationFailure(error)` returns the status and body for `UpstreamTimeoutError` (504) and for `UpstreamError` / `InvalidModelOutputError` (502), with today's messages, or `null` for anything else (the route rethrows it).
- The route keeps auth, input checks, model choice and logging. The response `meta` gains `invalid: number` and `knownLookup`; the log line gains `invalidCount`.

#### 2. Service tests

**File**: `src/lib/services/lesson-proposals.service.test.ts` (new)

**Intent**: Cover the failures a real database cannot easily produce.

**Contract**:

- Lookup fails: all proposals are returned, `knownLookup` is `"failed"`, `skippedKnown` is 0. The same with no client, reported as `"unavailable"`.
- Lookup works: the known word is absent and the rest keep their order.
- Collection lookup fails: proposals are returned with `inCollection: false`.
- Malformed output rejects, and the stub client was never called.
- `generationFailure`: 502 and 504 bodies hold `error` and `message` and no `proposals`; an unrelated error gives `null`.

#### 3. Notices

**File**: `src/lib/ai/generation-notices.ts` (new) with tests, `src/components/lesson/LessonGenerator.tsx`

**Intent**: Say when the list is incomplete or may contain known words.

**Contract**:

- `generationNotices({ remaining, skippedKnown, invalid, knownLookup }): string[]`, a pure function that reuses `skippedNotice` and returns lines in this order:
  1. the existing known-words line, when words were skipped;
  2. `Pominięto N niepoprawnych propozycji AI`, when `invalid > 0`;
  3. `Nie udało się sprawdzić znanych słów — lista może zawierać słowa odrzucone wcześniej.`, when `knownLookup` is not `"ok"` and proposals remain.
- Missing `invalid` means 0 and missing `knownLookup` means `"ok"`.
- With proposals, the lines appear above the draft like today's notice and clear at the same moments. With none left, they appear in the empty-state notice; `NO_PROPOSALS` is shown only when there are no lines.
- Fixed wording without plural forms, as in the existing notice. Tokens and roles as in the current notice.

#### 4. Kitchen sink

**File**: `src/components/dev/GenerateDraftStates.tsx`

**Intent**: Let a person see the new lines, since a failed lookup is hard to cause by hand.

**Contract**: The "Komunikaty nad szkicem" state shows all three lines, built with `generationNotices`.

### Success Criteria:

#### Automated Verification:

- Unit tests pass: `npm test`
- Lint, UI literal check and type check pass: `npm run lint`, `npm run check:ui-literals` and `npx astro check`
- Build passes: `npm run build && npm run check:client-only`
- Break-check: swallowing the lookup failure as `"ok"` turns a service test red

#### Manual Verification:

- `/dev/generate-states` shows the three notices correctly on desktop and phone width
- A normal lesson on local `/generate` still produces proposals and saves

**Implementation Note**: Do not build while `astro dev` is running. Pause for manual confirmation before Phase 4.

---

## Phase 4: Known words on a real database

### Overview

Prove risk #5 end to end: real rejections, the real lookup, and a model answer supplied by a stubbed `fetch`.

### Changes Required:

#### 1. Integration tests

**File**: `tests/db/known-words.test.ts` (new)

**Intent**: Show that what the accept path stores is what the next generation reads.

**Contract**: One user per scenario via `signUpUser`; rejections via `acceptBody`; the next lesson via `generateLessonProposals` with the real client. The expected words are written out as literals.

- **Rejection reasons**: one set rejects a word as known, one as too easy and one as "Błędne", and accepts one. The next answer proposes all four plus a new word, with the known and too-easy ones in different case and spacing. Exactly the "Błędne", accepted and new words remain, in order; `skippedKnown` is 2; the accepted word is `inCollection`.
- **"Ever" (FR-015)**: a word rejected as known in one set and as "Błędne" in a later one is still skipped.
- **Edited, then rejected**: a proposal edited to another word and then rejected as known suppresses the word the AI proposed, not the edited one.
- **Manual add**: a suppressed word is saved with `source: "manual"`, appears in `ownCards`, and is still skipped in the next lesson.
- **Failed generation**: a malformed answer rejects, and `ownCardCount` and `ownOutcomeCount` are unchanged.

### Success Criteria:

#### Automated Verification:

- DB suite passes on the local stack: `npm run test:db`
- Unit tests, lint and type check still pass: `npm test`, `npm run lint` and `npx astro check`
- Break-check: removing `rejected_too_easy` from the lookup turns a test red, and adding `rejected_wrong` turns a test red

**Implementation Note**: The local PostgREST is older than the one in CI, so the final proof is the CI `smoke` job after the user asks for a push.

---

## Phase 5: Docs

### Overview

Record the patterns, the changed contracts and the product exception.

### Changes Required:

#### 1. Test plan

**File**: `context/foundation/test-plan.md`

**Intent**: Give the next author a recipe and close the rollout phase.

**Contract**: §6.1 describes recorded-response tests (where recordings live, how to refresh them, damaging them in code, literals read by hand) and the known-words pattern; §6.5 gains a Phase 4 note with the findings left unfixed; §4 "API mocking" row updated; §3 Phase 4 status `complete`.

#### 2. PRD

**File**: `context/foundation/prd.md`

**Intent**: Record the decisions made while planning this change.

**Contract**: FR-015 gains a dated note: if rejected words cannot be checked, proposals are shown with a notice. Non-Functional Requirements gain a line: an unusable AI response gives a clear message and no proposals; single malformed proposals are skipped and counted for the user. Update `version` and `updated`.

#### 3. Contracts and guides

**File**: `docs/reference/contract-surfaces.md`, `AGENTS.md`, `README.md`

**Intent**: Keep the references true after the move to a service.

**Contract**: The `findKnownWordKeys` row points to the new service and mentions `meta.knownLookup`; add `generateLessonProposals` with its `meta` fields. `AGENTS.md` names the service and `record:responses`. `README.md` lists the new script.

### Success Criteria:

#### Automated Verification:

- Formatting passes on the changed documents: `npx prettier --check` with their paths
- No "TBD — see §3 Phase 4" text remains in the test plan

#### Manual Verification:

- The user confirms the wording of the FR-015 note

---

## Testing Strategy

### Unit Tests:

- Item validation, end reasons, notices, and the service's fallback paths with a stub client.
- Contract tests on recorded responses, as they are and damaged.

### Integration Tests:

- Rejection → next lesson → manual add, on a database built from the migrations.

### Manual Testing Steps:

1. Open `/dev/generate-states` and check the three notices.
2. Generate a short lesson locally, reject one word as "Znam / nieprzydatne" and one as "Błędne", then accept the set.
3. Generate the same text again: the first word is gone and the notice counts it. The second may come back.

## Performance Considerations

None: no new queries or model calls in the app. The recordings add three small JSON files used only by tests.

## Migration Notes

No database change. The new `meta` fields are optional in the UI, so an open tab keeps working during a deploy. Rolling back means reverting the commits.

## References

- Related research: `context/changes/testing-generation-guards/research.md`
- Similar database suite: `tests/db/ownership.test.ts`
- Earlier decisions changed here: `context/archive/2026-11-03-openrouter-generation-spike/plan.md:80`, `context/archive/2026-11-14-skip-known-words/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Recorded responses

#### Automated

- [x] 1.1 Three recordings exist, one per configured model, and each parses as JSON — a9513c0
- [x] 1.2 No recording contains an API key or an `Authorization` header — a9513c0
- [x] 1.3 Lint and type check pass: `npm run lint` and `npx astro check` — a9513c0

#### Manual

- [x] 1.4 The user has agreed to the paid calls and the recording run used their OpenRouter key — a9513c0
- [x] 1.5 The user or reviewer has read each recording and confirmed it is a normal, complete answer — a9513c0

### Phase 2: Model output guard

#### Automated

- [x] 2.1 Unit and contract tests pass: `npm test` — 01b2942
- [x] 2.2 Lint and type check pass: `npm run lint` and `npx astro check` — 01b2942
- [x] 2.3 Break-check: removing the all-malformed rule and removing the end-reason check each turn at least one test red — 01b2942

#### Manual

- [x] 2.4 The literals in the success tests were checked against the recordings by a person — 01b2942

### Phase 3: Service and notices

#### Automated

- [x] 3.1 Unit tests pass: `npm test` — f596845
- [x] 3.2 Lint, UI literal check and type check pass: `npm run lint`, `npm run check:ui-literals` and `npx astro check` — f596845
- [x] 3.3 Build passes: `npm run build && npm run check:client-only` — f596845
- [x] 3.4 Break-check: swallowing the lookup failure as `"ok"` turns a service test red — f596845

#### Manual

- [x] 3.5 `/dev/generate-states` shows the three notices correctly on desktop and phone width — f596845
- [x] 3.6 A normal lesson on local `/generate` still produces proposals and saves — f596845

### Phase 4: Known words on a real database

#### Automated

- [x] 4.1 DB suite passes on the local stack: `npm run test:db` — 24e5c44
- [x] 4.2 Unit tests, lint and type check still pass: `npm test`, `npm run lint` and `npx astro check` — 24e5c44
- [x] 4.3 Break-check: removing `rejected_too_easy` from the lookup turns a test red, and adding `rejected_wrong` turns a test red — 24e5c44

### Phase 5: Docs

#### Automated

- [x] 5.1 Formatting passes on the changed documents: `npx prettier --check` with their paths — 81c5084
- [x] 5.2 No "TBD — see §3 Phase 4" text remains in the test plan — 81c5084

#### Manual

- [x] 5.3 The user confirms the wording of the FR-015 note — 81c5084
