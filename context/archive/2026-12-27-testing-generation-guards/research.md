---
date: 2026-12-27T10:16:40+01:00
researcher: Claude (Opus 5.6) for Rafal A
git_commit: 378f89af9b1505a94aae087f44e60dc2dadef58f
branch: master
repository: lexio
topic: "Test rollout Phase 4 — generation guards (Risks #5, #7)"
tags: [research, testing, ai-generation, known-words, proposal-outcomes, openrouter, structured-output]
status: complete
last_updated: 2026-12-27
last_updated_by: Claude (Opus 5.6)
---

# Research: Test rollout Phase 4 — generation guards (Risks #5, #7)

**Date**: 2026-12-27T10:16:40+01:00
**Researcher**: Claude (Opus 5.6) for Rafal A
**Git Commit**: 378f89a (working tree has uncommitted `context/` edits only)
**Branch**: master
**Repository**: lexio

## Research Question

Ground Phase 4 of `context/foundation/test-plan.md` §3 ("Generation guards"):

- **#5**: known and too-easy rejections never return, "Błędne" rejections may return, manual add is still allowed. Challenge "a filter in code means the data is right".
- **#7**: an invalid, truncated or wrongly shaped model response ends in a clear error and no proposals or records appear. Challenge "we validate the response, so we are safe".

## Summary

- **#5 works on the normal path, but no test covers it end to end.** The real lookup returned the right keys for 9 of 10 awkward words in a probe on local Supabase. Existing tests cover a stubbed query, a pure filter, and a hand-copied query in `check-rls.mjs`, never the real service function against real data.
- **#5 has one deliberate hole.** If the lookup fails, every proposal is shown, known words included, and the user is not told. This was accepted in S-09, but it conflicts with "never proposed again" in the PRD.
- **#7 is only partly protected.** Broken JSON and a wrong root end in a clean 502. Three other cases return success today (all reproduced):
  1. every item has the wrong shape → 200 with an empty list, and the UI says the AI found no words;
  2. some items are invalid → 200 with the rest, and the UI does not mention the dropped ones;
  3. the provider reports `finish_reason` `length`, `error` or `content_filter`, but the content is valid JSON → 200.
- **No records can appear from a failed generation**: in the inspected route, nothing is written before the user accepts a set.
- Cases 1 and 3 contradict the test plan's Risk #7 wording, so honest tests for them start red. Case 2 and the failed lookup need a product decision before a test can be written.

## Oracle (what the code should do)

| #   | Rule                                                                                             | Source                                |
| --- | ------------------------------------------------------------------------------------------------ | ------------------------------------- |
| O1  | A word ever rejected as "Znam / nieprzydatne" or "Za łatwe" is never proposed again              | `context/foundation/prd.md:63`, `:92` |
| O2  | This applies to generation from PDF and pasted text                                              | `context/foundation/prd.md:92`        |
| O3  | A word rejected as "Błędne" may be proposed again                                                | `context/foundation/prd.md:92`        |
| O4  | Adding a suppressed word manually is allowed                                                     | `context/foundation/prd.md:92`        |
| O5  | An invalid, truncated or wrongly shaped response gives a clear error and no proposals or records | `context/foundation/test-plan.md:62`  |
| O6  | Partial proposals presented as success are a failure                                             | `context/foundation/test-plan.md:48`  |
| O7  | Nothing is saved to the collection before the set is accepted                                    | PRD US-01 acceptance criteria         |

The PRD does not describe what happens on invalid model output. O5 and O6 come from the test plan only.

## Detailed Findings

### Risk #5 — where rejections are read from

- `findKnownWordKeys` reads `proposal_outcomes` rows with outcome `rejected_known` or `rejected_too_easy` for the proposed words (`src/lib/services/flashcards.service.ts:171-192`). There is no time or source filter, and a later accept does not cancel a rejection.
- A rejected item stores the AI's original word, even if the user edited it first (`src/lib/ai/outcomes.ts:166-178`). The key therefore matches what the model proposed.
- The rejection is recorded only when the set is accepted. Rejections in a discarded draft are lost (`src/components/lesson/LessonGenerator.tsx:264-270`); the discard dialog says nothing will be saved.
- The route filters after generation and before marking collection words (`src/pages/api/ai/proposals.ts:143-145`). A known word already in the collection is also skipped; S-09 lists this as intended.
- Manual add uses `src/pages/api/ai/word-fill.ts`, which looks up the collection but does not call `findKnownWordKeys` or `dropKnownWords`. This matches O4.

### Risk #5 — word matching

The app key is `toKey` (`src/lib/ai/word-key.ts:2-4`); the database key is a generated column (`supabase/migrations/20261110224353_proposal_outcomes.sql:16`). Probe: ten words rejected as known through the real accept path, then looked up with the real function.

| Rejected word                                                                   | Suppressed? |
| ------------------------------------------------------------------------------- | ----------- |
| `plain`, `it's`, `don’t`, `say "hi"`, `pick (up)`, `a, b`, `back\slash`, `CAFÉ` | yes         |
| `give up` with a non-breaking space                                             | yes         |
| `odd "x", y` (a double quote together with a comma)                             | **no**      |

- One further word rejected as "Błędne" was correctly not returned.
- The missed word comes from the client library: it wraps values containing `,`, `(` or `)` in quotes but does not escape quotes inside them (`node_modules/@supabase/postgrest-js/src/PostgrestFilterBuilder.ts:36`, `:842`, version 2.116.0). In the probed batch the other word was still matched. Such a word is unlikely in vocabulary, so this is low value.
- The S-09 review warned that a non-breaking space would not match. Through the app's accept path it does match, because the text is normalised before saving (`src/lib/ai/outcomes.ts:31-33`). The warning could still apply to rows written another way.
- Inflected forms are not matched ("wilting" and "wilt" are different keys). S-09 excluded this on purpose, on the grounds that the model returns base forms. The measurements note that Claude Haiku kept some inflected forms (`context/archive/2026-11-03-openrouter-generation-spike/measurements.md`).

### Risk #5 — the lookup fails open

- `skipKnownWords` returns all proposals when the client is missing or the lookup throws (`src/pages/api/ai/proposals.ts:45-62`).
- The log line records `knownLookup: "failed"`, but the response has only `skippedKnown: 0` (`:146-172`), so the UI cannot tell a failed lookup from "nothing to skip".
- Very long lists trigger it: 150 keys of 95 characters failed in the probe, while 150 keys of 10, 20 and 50 characters worked. The S-09 review accepted this as unrealistic.

### Risk #7 — validation boundary

Two layers handle a response:

1. `requestStructuredJson` checks HTTP status, message content and JSON syntax (`src/lib/services/ai-generation.service.ts:152-220`). `finish_reason` is read only to describe an error that already happened (`:110-123`).
2. `parseProposals` throws only for a wrong root. Invalid items are dropped and counted (`src/lib/ai/proposals.ts:132-155`).

Probe: OpenRouter-shaped responses fed through the real `generateProposals`.

| Response                                                | Result today                    | Meets O5/O6?            |
| ------------------------------------------------------- | ------------------------------- | ----------------------- |
| JSON cut in the middle of an item                       | `UpstreamError`                 | yes                     |
| JSON inside a Markdown code fence                       | `UpstreamError`                 | yes                     |
| `{ "proposals": [] }`                                   | success, 0 proposals, 0 dropped | yes (a real "no words") |
| All items wrongly shaped                                | success, 0 proposals, 2 dropped | **no**                  |
| 1 valid and 2 invalid items                             | success, 1 proposal, 2 dropped  | **decision (D2)**       |
| Valid JSON, `finish_reason: "length"`                   | success, 1 proposal             | **no**                  |
| Valid JSON, `finish_reason: "error"` and a choice error | success, 1 proposal             | **no**                  |
| Valid JSON, `finish_reason: "content_filter"`           | success, 1 proposal             | **no**                  |
| `give up` and `give  up` (two spaces) in one response   | both kept as separate proposals | side finding            |

- OpenRouter documents five normalised finish reasons: `tool_calls`, `stop`, `length`, `content_filter`, `error`. It adds that some models may have others ([API overview](https://openrouter.ai/docs/api-reference/overview)). A choice can also carry its own `error`.
- The double-space case happens because the duplicate check only lowercases (`src/lib/ai/proposals.ts:147`) instead of using `toKey`.

### Risk #7 — what the user sees

- `UpstreamError` and `InvalidModelOutputError` become 502 with "Model AI nie odpowiedział poprawnie. Spróbuj ponownie."; a timeout becomes 504 (`src/pages/api/ai/proposals.ts:173-192`). The UI shows the message and offers a retry for both (`src/lib/utils.ts:14-16`).
- An empty list shows "AI nie znalazło słów do nauki w tym tekście." with no retry (`src/components/lesson/LessonGenerator.tsx:51`, `:238-241`). With all items invalid, that message is false.
- `meta.dropped` is sent to the browser, but the UI's response type does not include it (`src/components/lesson/LessonGenerator.tsx:59-63`).
- No records: the inspected route only reads from the database. Cards and outcomes are written by `POST /api/proposal-sets` after acceptance.

`fillWord` and `transcribePage` share the first layer, so a `finish_reason` check there would affect them too. Their parsers already reject any invalid result (`src/lib/ai/word-fill.ts:40-46`, `src/lib/ai/page-text.ts:41-47`).

## Existing Coverage

| Test                                                    | Covers                                                        | Does not cover                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| `src/lib/ai/known-words.test.ts`                        | filter with hand-written keys                                 | where the keys come from                                            |
| `src/lib/services/flashcards.service.test.ts:439-471`   | query shape with a stub client                                | whether real rows match                                             |
| `scripts/check-rls.mjs:1194-1231`                       | known, too easy, "Błędne", accepted, second user on a real DB | the service function; the query is copied into the script           |
| `src/lib/ai/proposals.test.ts:42-110`                   | dropping single items, wrong root                             | all items invalid                                                   |
| `src/lib/services/ai-generation.service.test.ts:42-139` | HTTP errors, non-JSON, cut JSON, wrong root, timeout          | valid JSON with a bad `finish_reason`; items without a usable shape |

No test exercises the `/api/ai/proposals` route, so its order of steps, status mapping and lookup fallback are uncovered.

## Suggested Test Shape

| Risk | Layer                                       | What it proves                                                                                                                                         |
| ---- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| #5   | Integration, `tests/db/known-words.test.ts` | After accepting a set with all three rejection reasons, a later proposal list loses exactly the known and too-easy words. Expected words are literals. |
| #5   | Integration, same file                      | A suppressed word can be saved manually, and stays suppressed for later lessons.                                                                       |
| #7   | Contract, recorded responses                | Full OpenRouter payloads go through `generateProposals` with only `fetch` replaced: one success per model, plus each failure above.                    |
| both | Hermetic route test                         | 502 with no `proposals` on bad output; the agreed behaviour when the lookup fails.                                                                     |

Practical points for the plan:

- `tests/db/support.ts` already has `signUpUser`, `lessonBody`, `rejectedItem` and `acceptBody`.
- The route imports `astro:env/server`, and `vitest.config.ts` has no alias for it. A route test needs an alias or mock, or the logic after generation moved into a function that takes its dependencies.
- No recorded model responses exist in the searched `scripts/`, `src/` and `tests/` folders. Real recordings need `OPENROUTER_API_KEY` and a small paid call per model (0.0019–0.0105 USD each for the 2026-11-03 full-lesson sample). Failure cases can be derived from a real recording by cutting or editing it.
- `/10x-tdd` fits the #7 fixes, for example: "a response whose items are all invalid is rejected with `InvalidModelOutputError`".

## Historical Context (from prior changes)

- `context/archive/2026-11-03-openrouter-generation-spike/plan.md:71`, `:80` — dropping malformed items instead of failing the whole generation was deliberate. **Still current**, and in tension with O6.
- Same change, `reviews/impl-review.md` F5 — `finish_reason` was added to error messages for diagnosis. **Still current**; it was not made a success condition.
- `context/archive/2026-11-14-skip-known-words/plan.md` — the unfiltered fallback was deliberate, so a paid generation would not fail. **Still current**, and in tension with O1.
- Same change, `reviews/impl-review.md` F1 (non-breaking space) — **contradicted for the app's accept path** by the probe. F2 (long URL) — **supported** at 150 keys of 95 characters.

## Related Research

- `context/changes/testing-sql-data-contract/` — set acceptance and outcome records
- `context/changes/testing-ownership-by-id/research.md` — two-user isolation

## Open Questions

Decisions for `/10x-plan`, each with a recommendation:

- **D1. Lookup of known words fails.** Keep showing everything silently, show everything with a notice, or return an error? _Recommendation: show the proposals with a notice_; the paid result is kept and the user knows why known words may appear. FR-015 may need a sentence allowing it.
- **D2. Some items are invalid.** Keep the valid ones silently, keep them and tell the user, or fail? _Recommendation: keep them and show how many were dropped_; this meets O6 without wasting a mostly good result.
- **D3. `finish_reason` other than `stop`.** Reject all others, or only `length`, `content_filter` and `error`? _Recommendation: reject those three_, since OpenRouter says other values may occur.

No decision is needed for "all items invalid": O5 calls for an error.

## Method Note

Results marked as probed come from a temporary script outside the repository, run on 2026-12-27 against the local Supabase stack. It created one throwaway test user there. No AI model was called, and no production data was touched. The local stack runs an older PostgREST than CI, so lookup results should be confirmed by the CI run of the new integration test.
