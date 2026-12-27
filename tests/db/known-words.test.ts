// Integration test (test plan risk #5: rejected words come back). What the accept path stores is what the next lesson
// reads: real rejections through the endpoint's chain, then `generateLessonProposals` with the real client. Only the
// model's answer is supplied, by a stubbed `fetch`.
// Oracle, FR-015: a word ever rejected as "Znam / nieprzydatne" or "Za łatwe" is never proposed again; a word rejected
// as "Błędne" may be; adding a suppressed word manually is still allowed.
// Expected words are literals, never computed with `toKey` or `dropKnownWords`.
import { describe, expect, it } from "vitest";
import { InvalidModelOutputError } from "@/lib/ai/proposals";
import { generateLessonProposals } from "@/lib/services/lesson-proposals.service";
import {
  acceptBody,
  acceptedItem,
  lessonBody,
  ownCardCount,
  ownCards,
  ownOutcomeCount,
  proposal,
  rejectedItem,
  signUpUser,
  TEST_MODEL,
  type DbClient,
} from "./support";

/** Runs the next lesson for this user; the model answers with `items`. */
function nextLesson(client: DbClient, items: unknown[]) {
  const answer = { choices: [{ message: { content: JSON.stringify({ proposals: items }) }, finish_reason: "stop" }] };
  return generateLessonProposals({
    text: "Lesson text.",
    model: "anthropic/claude-haiku-5.5",
    apiKey: "test-key",
    client,
    fetchImpl: () => Promise.resolve(Response.json(answer)),
  });
}

/** A model answer proposing these words, each with an example sentence (the model must always give one). */
function answerWith(...words: string[]) {
  return words.map((word) => proposal(word, { exampleSentence: "An example sentence." }));
}

describe("known words across lessons", () => {
  it("skips known and too-easy words, and proposes wrong, accepted and new ones", async () => {
    const { client } = await signUpUser("known-reasons");
    await acceptBody(
      client,
      lessonBody("Lesson 1", [
        rejectedItem(proposal("set off"), "reject_known"),
        rejectedItem(proposal("house"), "reject_too_easy"),
        rejectedItem(proposal("carry on"), "reject_wrong"),
        acceptedItem(proposal("give up")),
      ]),
    );

    const result = await nextLesson(client, answerWith("Set  Off", "carry on", "HOUSE", "give up", "look after"));

    expect(result.proposals.map(({ word, inCollection }) => ({ word, inCollection }))).toEqual([
      { word: "carry on", inCollection: false },
      { word: "give up", inCollection: true },
      { word: "look after", inCollection: false },
    ]);
    expect(result).toMatchObject({ skippedKnown: 2, knownLookup: "ok" });
  });

  it("keeps skipping a known word that a later lesson rejected as wrong", async () => {
    const { client } = await signUpUser("known-ever");
    await acceptBody(client, lessonBody("Lesson 1", [rejectedItem(proposal("set off"), "reject_known")]));
    await acceptBody(client, lessonBody("Lesson 2", [rejectedItem(proposal("set off"), "reject_wrong")]));

    const result = await nextLesson(client, answerWith("set off", "look after"));

    expect(result.proposals.map((item) => item.word)).toEqual(["look after"]);
  });

  it("skips the word the AI proposed, not the one it was edited to before the rejection", async () => {
    const { client } = await signUpUser("known-edited");
    const original = proposal("set off");
    const edited = { ...rejectedItem(original, "reject_known"), final: { ...original, word: "set out" } };
    await acceptBody(client, lessonBody("Lesson 1", [edited]));

    const result = await nextLesson(client, answerWith("set off", "set out"));

    expect(result.proposals.map((item) => item.word)).toEqual(["set out"]);
  });

  it("lets the user add a skipped word manually and still skips it in later lessons", async () => {
    const { client } = await signUpUser("known-manual");
    await acceptBody(client, lessonBody("Lesson 1", [rejectedItem(proposal("set off"), "reject_known")]));
    await acceptBody(client, { source: "manual", model: TEST_MODEL, items: [acceptedItem(proposal("set off"))] });

    expect((await ownCards(client)).map((card) => card.word)).toEqual(["set off"]);
    const result = await nextLesson(client, answerWith("set off", "look after"));
    expect(result.proposals.map((item) => item.word)).toEqual(["look after"]);
  });

  it("stores nothing when the model's answer is malformed", async () => {
    const { client } = await signUpUser("known-malformed");
    await acceptBody(
      client,
      lessonBody("Lesson 1", [acceptedItem(proposal("give up")), rejectedItem(proposal("set off"), "reject_known")]),
    );

    await expect(nextLesson(client, [{ term: "look after" }])).rejects.toBeInstanceOf(InvalidModelOutputError);

    expect(await ownCardCount(client)).toBe(1);
    expect(await ownOutcomeCount(client)).toBe(2);
  });
});
