// Contract tests on full OpenRouter responses recorded by `npm run record:responses`. Only `fetch` is replaced.
// Expected counts and words are literals read from the recordings by hand, never computed with production code.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { InvalidModelOutputError } from "@/lib/ai/proposals";
import { UpstreamError, fillWord, generateProposals, transcribePage } from "./ai-generation.service";

interface Choice {
  message: { content: string };
  finish_reason?: string;
  error?: unknown;
}

interface Recording {
  choices: [Choice];
}

type Item = Record<string, unknown>;

function recording(file: string): Recording {
  const url = new URL(`../../../tests/fixtures/openrouter/${file}`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8")) as Recording;
}

function respondWith(body: unknown): typeof fetch {
  return () => Promise.resolve(Response.json(body));
}

const model = "anthropic/claude-haiku-5.5";
const apiKey = "test-key";

function generate(body: unknown) {
  return generateProposals({ text: "Lesson text.", model, apiKey, fetchImpl: respondWith(body) });
}

/** The Haiku recording (26 proposals) with its single choice changed by `damage`. */
function damaged(damage: (choice: Choice) => void): Recording {
  const body = recording("anthropic__claude-haiku-5.5.json");
  damage(body.choices[0]);
  return body;
}

/** Rewrites the list of items inside the recorded message content. */
function withItems(change: (items: Item[]) => unknown[]) {
  return (choice: Choice) => {
    const { proposals } = JSON.parse(choice.message.content) as { proposals: Item[] };
    choice.message.content = JSON.stringify({ proposals: change(proposals) });
  };
}

/** Cuts the recorded content in the middle of an item. */
function cutContent(choice: Choice) {
  const { content } = choice.message;
  choice.message.content = content.slice(0, content.indexOf('"translation"', content.length / 2));
}

function withEndReason(reason: string | undefined) {
  return (choice: Choice) => {
    choice.finish_reason = reason;
  };
}

describe("generateProposals on recorded responses", () => {
  it.each([
    { file: "anthropic__claude-haiku-5.5.json", count: 26, firstWord: "give up" },
    { file: "google__gemini-3.8-flash.json", count: 17, firstWord: "give up" },
    { file: "openai__gpt-6-luna.json", count: 27, firstWord: "give up" },
  ])("returns every proposal of $file", async ({ file, count, firstWord }) => {
    const result = await generate(recording(file));
    expect(result.proposals).toHaveLength(count);
    expect(result.proposals[0]?.word).toBe(firstWord);
    expect(result.invalid).toBe(0);
  });

  it.each([
    {
      name: "content cut in the middle of an item",
      damage: (choice: Choice) => {
        cutContent(choice);
        choice.finish_reason = "length";
      },
      error: UpstreamError,
    },
    // The provider reports a normal end, so only the JSON check can catch it.
    { name: "cut content that ended with stop", damage: cutContent, error: UpstreamError },
    { name: "valid content that ended with length", damage: withEndReason("length"), error: UpstreamError },
    {
      name: "valid content that ended with content_filter",
      damage: withEndReason("content_filter"),
      error: UpstreamError,
    },
    { name: "valid content that ended with error", damage: withEndReason("error"), error: UpstreamError },
    {
      name: "valid content with a choice-level error",
      damage: (choice: Choice) => {
        choice.error = { code: 502, message: "Provider disconnected" };
      },
      error: UpstreamError,
    },
    {
      name: "items with renamed keys",
      damage: withItems((items) =>
        items.map(({ word, translation, ...rest }) => ({ ...rest, term: word, polish: translation })),
      ),
      error: InvalidModelOutputError,
    },
    {
      name: "items that are not objects",
      damage: withItems((items) => items.map((item) => item.word)),
      error: InvalidModelOutputError,
    },
    {
      name: "content inside a code fence",
      damage: (choice: Choice) => {
        choice.message.content = `\`\`\`json\n${choice.message.content}\n\`\`\``;
      },
      error: UpstreamError,
    },
    {
      name: "a root that is an array",
      damage: (choice: Choice) => {
        const { proposals } = JSON.parse(choice.message.content) as { proposals: Item[] };
        choice.message.content = JSON.stringify(proposals);
      },
      error: InvalidModelOutputError,
    },
  ])("rejects $name", async ({ damage, error }) => {
    await expect(generate(damaged(damage))).rejects.toBeInstanceOf(error);
  });

  // The route logs these messages, so they must say what happened and never hold the content.
  it.each([
    { name: "a failed end reason", damage: withEndReason("length"), expected: "finish_reason: length" },
    { name: "cut content", damage: cutContent, expected: "finish_reason: stop" },
    {
      name: "a choice-level error",
      damage: (choice: Choice) => {
        choice.error = { code: 502, message: "Provider disconnected" };
      },
      expected: "error: Provider disconnected",
    },
  ])("describes $name in the error without the content", async ({ damage, expected }) => {
    const error: unknown = await generate(damaged(damage)).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(UpstreamError);
    expect(String(error)).toContain(expected);
    expect(String(error)).not.toContain("give up");
  });

  it("keeps the good items and counts the malformed ones", async () => {
    const body = damaged(
      withItems((items) => items.map((item, i) => (i === 3 || i === 10 ? { ...item, translation: undefined } : item))),
    );
    const result = await generate(body);
    expect(result.proposals).toHaveLength(24);
    expect(result.invalid).toBe(2);
  });

  it("accepts an empty list as a lesson without words", async () => {
    const result = await generate(damaged(withItems(() => [])));
    expect(result.proposals).toEqual([]);
    expect(result.invalid).toBe(0);
  });

  it.each([{ reason: undefined }, { reason: "something_new" }])(
    "accepts the end reason $reason",
    async ({ reason }) => {
      const result = await generate(damaged(withEndReason(reason)));
      expect(result.proposals).toHaveLength(26);
    },
  );
});

describe("other AI calls that ended with length", () => {
  function cutOff(content: unknown): typeof fetch {
    return respondWith(
      damaged((choice) => {
        choice.message.content = JSON.stringify(content);
        choice.finish_reason = "length";
      }),
    );
  }

  it("fillWord rejects a valid fill", async () => {
    const fill = {
      word: "bank",
      translation: "brzeg",
      additionalMeanings: [],
      exampleSentence: "We sat on the river bank.",
      cefr: "A2",
    };
    await expect(fillWord({ word: "bank", model, apiKey, fetchImpl: cutOff(fill) })).rejects.toBeInstanceOf(
      UpstreamError,
    );
  });

  it("transcribePage rejects a valid transcription", async () => {
    const image = "data:image/jpeg;base64,/9j/4AAQ";
    const page = { text: "Unit 3\nFood and drink", unreadable: false };
    await expect(transcribePage({ image, model, apiKey, fetchImpl: cutOff(page) })).rejects.toBeInstanceOf(
      UpstreamError,
    );
  });
});
