# Generation Guards — Plan Brief

> Full plan: `context/changes/testing-generation-guards/plan.md`
> Research: `context/changes/testing-generation-guards/research.md`

## What & Why

This is rollout Phase 4 of the test plan (risks #5 and #7). It proves that words rejected as "Znam / nieprzydatne" or "Za łatwe" stay out of later lessons, and that bad AI output ends in a clear error. Some correct tests would fail today, so the plan includes the small fixes they need.

## Starting Point

Skipping known words works in normal use, but no test runs the real lookup on real data, and a failed lookup is hidden from the user. Broken JSON already gives an error. A response with only malformed items is shown as "no words found", and a cut-off response is accepted if its JSON happens to be valid.

## Desired End State

Unusable AI output gives the existing error message and no proposals. If only some items are malformed, the user gets the good ones and sees how many were skipped. If known words cannot be checked, the proposals come with a notice. Tests with real recorded responses and a real database protect all of this.

## Key Decisions Made

| Decision                        | Choice                                | Why (1 sentence)                                                                  | Source   |
| ------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------- | -------- |
| Known-words lookup fails        | Show proposals with a notice          | Keeps a paid result and explains why known words may appear                       | Plan     |
| Some items are malformed        | Keep the good ones and show the count | Does not waste a mostly good result or hide that it is incomplete                 | Plan     |
| All items are malformed         | Error                                 | The test plan asks for a clear error, and "no words found" is false               | Research |
| End reasons treated as failures | `length`, `content_filter`, `error`   | Catches documented failures without breaking models that report something unusual | Plan     |
| Where the end-reason check runs | Lessons, word fill and scanned pages  | They share one request function and have the same problem                         | Plan     |
| Example responses               | Recorded from the three real models   | Tests then use each model's real response format                                  | Plan     |
| Testing the route logic         | Move it into a service                | Project rules do not allow tested modules to import `astro:*`                     | Plan     |

## Scope

**In scope:**

- a recording script and three recordings;
- stricter checks of AI output, and a count of malformed items;
- a service for the steps after generation;
- two new notices on `/generate`;
- unit, contract and database tests;
- docs, including a short exception in FR-015.

**Out of scope:**

- retries or switching models;
- prompt changes and migrations;
- matching inflected forms;
- browser tests and Stryker;
- two rare word-matching cases listed in the full plan.

## Architecture / Approach

`POST /api/ai/proposals` stays a thin wrapper: sign-in, input checks and logging. A new `generateLessonProposals` runs generation → known-words filter → collection marking, and takes its database client and `fetch` as parameters. Unit tests pass a stub client; database tests pass a real one. Only `fetch` is replaced, so the real validation always runs.

## Phases at a Glance

| Phase                             | What it delivers                                     | Key risk                                             |
| --------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| 1. Recorded responses             | Script and one saved response per model              | Needs your OpenRouter key and three small paid calls |
| 2. Model output guard             | Bad output becomes an error; malformed items counted | Also affects word fill and scanned pages             |
| 3. Service and notices            | Testable service, two new notices on `/generate`     | Moving route code without changing its behaviour     |
| 4. Known words on a real database | End-to-end proof of FR-015                           | Local database API is older than CI's                |
| 5. Docs                           | Cookbook, test plan status, contracts, FR-015 note   | Low                                                  |

**Prerequisites:** the local Supabase stack, and an OpenRouter key with a little credit.
**Estimated effort:** about 2–3 sessions across 5 phases.

## Open Risks & Assumptions

- One scanned page that ends with a rejected reason stops the whole scan with an error. Cut-off JSON already does this today.
- The recordings show each model's format on the day they were made; refresh them after changing the model list.
- The database tests are fully confirmed only when CI runs, after a push you ask for.

## Success Criteria (Summary)

- A word you rejected as known or too easy is not proposed again, and this is proven on a real database.
- Unusable AI output always reaches you as an error, never as "no words found".
- When a list is incomplete or could not be checked, the screen says so.
