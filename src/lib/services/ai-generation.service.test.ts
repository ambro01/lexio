import { describe, expect, it } from "vitest";
import {
  OPENROUTER_URL,
  UpstreamError,
  UpstreamTimeoutError,
  fillWord,
  generateProposals,
  transcribePage,
} from "./ai-generation.service";
import { PAGE_TEXT_JSON_SCHEMA, PAGE_TEXT_SYSTEM_PROMPT } from "@/lib/ai/page-text";
import { InvalidModelOutputError } from "@/lib/ai/proposals";
import { WORD_FILL_JSON_SCHEMA } from "@/lib/ai/word-fill";

const proposal = {
  word: "give up",
  translation: "poddać się",
  additionalMeanings: [],
  exampleSentence: "Don't give up now.",
  cefr: "B1",
};

function completion(content: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({ model: "anthropic/claude-haiku-5.5", choices: [{ message: { content } }], ...extra });
}

interface Call {
  url: string;
  init: RequestInit | undefined;
}

function stubFetch(respond: (init: RequestInit | undefined) => Promise<Response>) {
  const calls: Call[] = [];
  const fetchImpl: typeof fetch = (input, init) => {
    calls.push({ url: typeof input === "string" ? input : input instanceof URL ? input.href : input.url, init });
    return respond(init);
  };
  return { calls, fetchImpl };
}

const baseOpts = { text: "I will never give up.", model: "anthropic/claude-haiku-5.5", apiKey: "test-key" } as const;

describe("generateProposals", () => {
  it("calls the overridden base URL when one is given", async () => {
    const { calls, fetchImpl } = stubFetch(() =>
      Promise.resolve(completion(JSON.stringify({ proposals: [proposal] }))),
    );

    await generateProposals({ ...baseOpts, fetchImpl, baseUrl: "http://localhost:3199" });

    expect(calls.map((call) => call.url)).toEqual(["http://localhost:3199/chat/completions"]);
  });

  it("sends model, json_schema and auth header and returns proposals with usage", async () => {
    const { calls, fetchImpl } = stubFetch(() =>
      Promise.resolve(
        completion(JSON.stringify({ proposals: [proposal] }), {
          usage: { prompt_tokens: 120, completion_tokens: 40, cost: 0.0012 },
        }),
      ),
    );

    const result = await generateProposals({ ...baseOpts, fetchImpl });

    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call.url).toBe(OPENROUTER_URL);
    expect(call.init?.method).toBe("POST");
    const headers = new Headers(call.init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer test-key");
    expect(headers.get("X-Title")).toBe("Lexio");
    const body = JSON.parse(call.init?.body as string) as {
      model: string;
      messages: { role: string; content: string }[];
      response_format: { type: string; json_schema: { strict: boolean } };
      usage: { include: boolean };
    };
    expect(body.model).toBe("anthropic/claude-haiku-5.5");
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.usage.include).toBe(true);
    expect(body.messages.map((m) => m.role)).toEqual(["system", "user"]);
    expect(typeof body.messages[1]?.content).toBe("string");
    expect(body.messages[1]?.content).toContain(baseOpts.text);

    expect(result.proposals).toEqual([proposal]);
    expect(result.dropped).toBe(0);
    expect(result.model).toBe("anthropic/claude-haiku-5.5");
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(result.usage).toEqual({ promptTokens: 120, completionTokens: 40, costUsd: 0.0012 });
  });

  it("maps HTTP 500 to UpstreamError", async () => {
    const { fetchImpl } = stubFetch(() => Promise.resolve(new Response("boom", { status: 500 })));
    await expect(generateProposals({ ...baseOpts, fetchImpl })).rejects.toBeInstanceOf(UpstreamError);
  });

  it("maps a network failure to UpstreamError", async () => {
    const { fetchImpl } = stubFetch(() => Promise.reject(new TypeError("fetch failed")));
    await expect(generateProposals({ ...baseOpts, fetchImpl })).rejects.toBeInstanceOf(UpstreamError);
  });

  it("maps non-JSON message content to UpstreamError", async () => {
    const { fetchImpl } = stubFetch(() => Promise.resolve(completion("Sure! Here are your words:")));
    await expect(generateProposals({ ...baseOpts, fetchImpl })).rejects.toBeInstanceOf(UpstreamError);
  });

  it("includes finish_reason when truncated content is not JSON", async () => {
    const { fetchImpl } = stubFetch(() =>
      Promise.resolve(Response.json({ choices: [{ message: { content: '{"proposals": [' }, finish_reason: "stop" }] })),
    );
    await expect(generateProposals({ ...baseOpts, fetchImpl })).rejects.toThrow("not JSON (finish_reason: stop)");
  });

  it("includes the OpenRouter error message for a non-2xx response", async () => {
    const { fetchImpl } = stubFetch(() =>
      Promise.resolve(Response.json({ error: { message: "Provider rejected response_format" } }, { status: 400 })),
    );
    await expect(generateProposals({ ...baseOpts, fetchImpl })).rejects.toThrow(
      "HTTP 400 (error: Provider rejected response_format)",
    );
  });

  it("maps missing message content to UpstreamError", async () => {
    const { fetchImpl } = stubFetch(() => Promise.resolve(Response.json({ choices: [] })));
    await expect(generateProposals({ ...baseOpts, fetchImpl })).rejects.toBeInstanceOf(UpstreamError);
  });

  it("propagates InvalidModelOutputError for a bad root", async () => {
    const { fetchImpl } = stubFetch(() => Promise.resolve(completion(JSON.stringify([proposal]))));
    await expect(generateProposals({ ...baseOpts, fetchImpl })).rejects.toBeInstanceOf(InvalidModelOutputError);
  });

  it("maps a timeout abort to UpstreamTimeoutError", async () => {
    const { fetchImpl } = stubFetch(
      (init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          signal?.addEventListener("abort", () => {
            reject(signal.reason as Error);
          });
        }),
    );
    await expect(generateProposals({ ...baseOpts, fetchImpl, timeoutMs: 10 })).rejects.toBeInstanceOf(
      UpstreamTimeoutError,
    );
  });
});

describe("fillWord", () => {
  const fill = {
    word: "bank",
    translation: "brzeg",
    additionalMeanings: ["bank"],
    exampleSentence: "We sat on the river bank.",
    cefr: "A2",
  };
  const fillOpts = { word: "bank", model: "anthropic/claude-haiku-5.5", apiKey: "test-key" } as const;

  interface SentBody {
    messages: { role: string; content: string }[];
    response_format: { json_schema: { name: string; strict: boolean; schema: unknown } };
    max_tokens: number;
  }

  it("sends the word-fill schema and the Word/Context message and returns the proposal", async () => {
    const { calls, fetchImpl } = stubFetch(() =>
      Promise.resolve(completion(JSON.stringify(fill), { usage: { prompt_tokens: 90, completion_tokens: 30 } })),
    );

    const result = await fillWord({ ...fillOpts, context: "I sat on the bank of the river", fetchImpl });

    expect(calls).toHaveLength(1);
    const body = JSON.parse(calls[0]?.init?.body as string) as SentBody;
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema).toEqual(WORD_FILL_JSON_SCHEMA);
    expect(body.max_tokens).toBe(2000);
    expect(body.messages[1]?.content).toBe("Word: bank\nContext: I sat on the bank of the river");

    expect(result.proposal).toEqual(fill);
    expect(result.model).toBe("anthropic/claude-haiku-5.5");
    expect(result.usage).toEqual({ promptTokens: 90, completionTokens: 30, costUsd: undefined });
  });

  it("sends only the Word line without a context", async () => {
    const { calls, fetchImpl } = stubFetch(() => Promise.resolve(completion(JSON.stringify(fill))));
    await fillWord({ ...fillOpts, fetchImpl });
    const body = JSON.parse(calls[0]?.init?.body as string) as SentBody;
    expect(body.messages[1]?.content).toBe("Word: bank");
  });

  it("throws InvalidModelOutputError for an invalid fill", async () => {
    const { fetchImpl } = stubFetch(() => Promise.resolve(completion(JSON.stringify({ ...fill, cefr: "Z9" }))));
    await expect(fillWord({ ...fillOpts, fetchImpl })).rejects.toBeInstanceOf(InvalidModelOutputError);
  });

  it("maps HTTP 500 to UpstreamError", async () => {
    const { fetchImpl } = stubFetch(() => Promise.resolve(new Response("boom", { status: 500 })));
    await expect(fillWord({ ...fillOpts, fetchImpl })).rejects.toBeInstanceOf(UpstreamError);
  });
});

describe("transcribePage", () => {
  const image = "data:image/jpeg;base64,/9j/4AAQ";
  const pageOpts = { image, model: "anthropic/claude-haiku-5.5", apiKey: "test-key" } as const;

  interface SentBody {
    messages: { role: string; content: unknown }[];
    response_format: { json_schema: { name: string; strict: boolean; schema: unknown } };
    max_tokens: number;
  }

  it("sends the image part and the page_text schema and returns the trimmed text", async () => {
    const { calls, fetchImpl } = stubFetch(() =>
      Promise.resolve(
        completion(JSON.stringify({ text: " Unit 3\nFood and drink ", unreadable: false }), {
          usage: { prompt_tokens: 1500, completion_tokens: 480 },
        }),
      ),
    );

    const result = await transcribePage({ ...pageOpts, fetchImpl });

    expect(calls).toHaveLength(1);
    const body = JSON.parse(calls[0]?.init?.body as string) as SentBody;
    expect(body.messages[0]).toEqual({ role: "system", content: PAGE_TEXT_SYSTEM_PROMPT });
    expect(body.messages[1]).toEqual({
      role: "user",
      content: [
        { type: "text", text: "Transcribe this lesson page." },
        { type: "image_url", image_url: { url: image } },
      ],
    });
    expect(body.response_format.json_schema.name).toBe("page_text");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema).toEqual(PAGE_TEXT_JSON_SCHEMA);
    expect(body.max_tokens).toBe(3000);

    expect(result.text).toBe("Unit 3\nFood and drink");
    expect(result.unreadable).toBe(false);
    expect(result.model).toBe("anthropic/claude-haiku-5.5");
    expect(result.usage).toEqual({ promptTokens: 1500, completionTokens: 480, costUsd: undefined });
  });

  it("passes unreadable through", async () => {
    const { fetchImpl } = stubFetch(() =>
      Promise.resolve(completion(JSON.stringify({ text: "Unit 3", unreadable: true }))),
    );
    const result = await transcribePage({ ...pageOpts, fetchImpl });
    expect(result).toMatchObject({ text: "Unit 3", unreadable: true });
  });

  it("throws InvalidModelOutputError for an invalid transcription", async () => {
    const { fetchImpl } = stubFetch(() => Promise.resolve(completion(JSON.stringify({ text: 42 }))));
    await expect(transcribePage({ ...pageOpts, fetchImpl })).rejects.toBeInstanceOf(InvalidModelOutputError);
  });

  it("maps HTTP 500 to UpstreamError", async () => {
    const { fetchImpl } = stubFetch(() => Promise.resolve(new Response("boom", { status: 500 })));
    await expect(transcribePage({ ...pageOpts, fetchImpl })).rejects.toBeInstanceOf(UpstreamError);
  });

  it("maps a timeout abort to UpstreamTimeoutError", async () => {
    const { fetchImpl } = stubFetch(
      (init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          signal?.addEventListener("abort", () => {
            reject(signal.reason as Error);
          });
        }),
    );
    await expect(transcribePage({ ...pageOpts, fetchImpl, timeoutMs: 10 })).rejects.toBeInstanceOf(
      UpstreamTimeoutError,
    );
  });
});
