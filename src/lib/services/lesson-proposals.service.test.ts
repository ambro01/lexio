import { describe, expect, it } from "vitest";
import { InvalidModelOutputError } from "@/lib/ai/proposals";
import { UpstreamError, UpstreamTimeoutError } from "./ai-generation.service";
import type { FlashcardsClient } from "./flashcards.service";
import { generateLessonProposals, generationFailure } from "./lesson-proposals.service";

type Table = "proposal_outcomes" | "flashcards";
type LookupResult = { wordKeys: string[] } | "error";

/** Stand-in for the Supabase client: each table answers with word keys or an error, and queries are recorded. */
function stubClient(results: Partial<Record<Table, LookupResult>>) {
  const queried: string[] = [];
  const client = {
    from: (table: Table) => {
      queried.push(table);
      const result = results[table] ?? { wordKeys: [] };
      const answer =
        result === "error"
          ? { data: null, error: { code: "XX000", message: "lookup failed" } }
          : { data: result.wordKeys.map((word_key) => ({ word_key })), error: null };
      const builder = {
        select: () => builder,
        in: () => builder,
        then: (resolve: (value: unknown) => unknown) => Promise.resolve(answer).then(resolve),
      };
      return builder;
    },
  };
  return { client: client as unknown as FlashcardsClient, queried };
}

function item(word: string) {
  return {
    word,
    translation: "tłumaczenie",
    additionalMeanings: [],
    exampleSentence: `A sentence with ${word}.`,
    cefr: "B1",
  };
}

function generate(
  client: FlashcardsClient | null,
  items: unknown[] = [item("give up"), item("savings"), item("queue")],
) {
  const body = { choices: [{ message: { content: JSON.stringify({ proposals: items }) }, finish_reason: "stop" }] };
  return generateLessonProposals({
    text: "Lesson text.",
    model: "anthropic/claude-haiku-5.5",
    apiKey: "test-key",
    client,
    fetchImpl: () => Promise.resolve(Response.json(body)),
  });
}

describe("generateLessonProposals", () => {
  it("skips a known word, keeps the order and marks words from the collection", async () => {
    const { client } = stubClient({
      proposal_outcomes: { wordKeys: ["savings"] },
      flashcards: { wordKeys: ["queue"] },
    });
    const result = await generate(client);
    expect(result.proposals.map(({ word, inCollection }) => ({ word, inCollection }))).toEqual([
      { word: "give up", inCollection: false },
      { word: "queue", inCollection: true },
    ]);
    expect(result).toMatchObject({ skippedKnown: 1, knownLookup: "ok", inCollectionLookup: "ok" });
  });

  it.each([
    {
      name: "the known-words lookup fails",
      client: stubClient({ proposal_outcomes: "error" }).client,
      lookup: "failed",
    },
    { name: "there is no client", client: null, lookup: "unavailable" },
  ])("returns every proposal and says so when $name", async ({ client, lookup }) => {
    const result = await generate(client);
    expect(result.proposals.map((proposal) => proposal.word)).toEqual(["give up", "savings", "queue"]);
    expect(result).toMatchObject({ skippedKnown: 0, knownLookup: lookup });
  });

  it("returns proposals as not in the collection when that lookup fails", async () => {
    const result = await generate(stubClient({ flashcards: "error" }).client);
    expect(result.proposals.map((proposal) => proposal.inCollection)).toEqual([false, false, false]);
    expect(result).toMatchObject({ knownLookup: "ok", inCollectionLookup: "failed" });
  });

  it("reports malformed and removed items", async () => {
    const result = await generate(stubClient({}).client, [item("give up"), item("Give Up"), { term: "queue" }]);
    expect(result).toMatchObject({ dropped: 2, invalid: 1 });
  });

  it("rejects malformed output without touching the database", async () => {
    const { client, queried } = stubClient({});
    await expect(generate(client, [{ term: "queue" }])).rejects.toBeInstanceOf(InvalidModelOutputError);
    expect(queried).toEqual([]);
  });
});

describe("generationFailure", () => {
  const upstream = {
    status: 502,
    body: { error: "upstream", message: "Model AI nie odpowiedział poprawnie. Spróbuj ponownie." },
  };

  // Exact bodies, so a failure can never carry proposals.
  it.each([
    { error: new UpstreamError("x"), expected: upstream },
    { error: new InvalidModelOutputError("x"), expected: upstream },
    {
      error: new UpstreamTimeoutError("x"),
      expected: {
        status: 504,
        body: { error: "timeout", message: "Generowanie trwało zbyt długo. Spróbuj ponownie." },
      },
    },
    { error: new TypeError("x"), expected: null },
  ])("maps $error.name", ({ error, expected }) => {
    expect(generationFailure(error)).toEqual(expected);
  });
});
