import type { AiModelId } from "@/lib/ai/models";
import { PAGE_TEXT_JSON_SCHEMA, PAGE_TEXT_SYSTEM_PROMPT, parsePageText } from "@/lib/ai/page-text";
import { PROPOSALS_JSON_SCHEMA, parseProposals, type Proposal } from "@/lib/ai/proposals";
import { WORD_FILL_JSON_SCHEMA, WORD_FILL_SYSTEM_PROMPT, parseWordFill, wordFillUserMessage } from "@/lib/ai/word-fill";
import { isRecord } from "@/lib/utils";

export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const APP_URL = "https://lexio.rafalambro.workers.dev";
const APP_TITLE = "Lexio";
const DEFAULT_TIMEOUT_MS = 60000;
const MAX_TOKENS = 8000;
/**
 * One card is a few hundred tokens of JSON (bounded by the schema), but some OpenRouter providers count a
 * model's reasoning tokens toward max_tokens, so the cap leaves room for that instead of cutting the JSON off.
 */
const WORD_FILL_MAX_TOKENS = 2000;
/** A page is about 500 output tokens; the headroom covers reasoning-token counting, as in `WORD_FILL_MAX_TOKENS`. */
const PAGE_TEXT_MAX_TOKENS = 3000;
const TEMPERATURE = 0.2;

export const SYSTEM_PROMPT = [
  "You help a Polish adult learner of English build vocabulary flashcards from a lesson text.",
  "Pick the words and phrasal verbs from the lesson that are worth learning.",
  "Skip exercise instructions, names of people and places, and trivial function words such as articles, pronouns, basic prepositions and auxiliary verbs.",
  "Give each word in its English base form; phrasal verbs are allowed.",
  "Translate each word into Polish in the meaning used in the text.",
  "List other common meanings of the word in Polish, or an empty list if there are none.",
  "Write one short English example sentence using the word.",
  "Estimate the CEFR level (A1, A2, B1, B2, C1 or C2) of each word.",
  "List each word only once.",
  "Answer only with JSON matching the provided schema.",
].join(" ");

export interface GenerationUsage {
  promptTokens?: number;
  completionTokens?: number;
  costUsd?: number;
}

export interface GenerationResult {
  proposals: Proposal[];
  /** Every item removed from the model's list, including repeated words and items over the set limit. */
  dropped: number;
  /** Only the malformed items among `dropped`. */
  invalid: number;
  model: string;
  durationMs: number;
  usage: GenerationUsage;
}

export interface GenerateProposalsOptions {
  text: string;
  model: AiModelId;
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** OpenRouter failed: non-2xx status, network failure, a failed end reason, or a response without usable JSON content. */
export class UpstreamError extends Error {
  override name = "UpstreamError";
  readonly status: number | undefined;

  constructor(message: string, options?: { status?: number; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.status = options?.status;
  }
}

/** OpenRouter did not answer within the timeout. */
export class UpstreamTimeoutError extends Error {
  override name = "UpstreamTimeoutError";
}

/** `AbortSignal.timeout` rejects with a DOMException named "TimeoutError" (some runtimes report "AbortError"). */
function isAbortError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("name" in error)) {
    return false;
  }
  return error.name === "TimeoutError" || error.name === "AbortError";
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readUsage(payload: Record<string, unknown>): GenerationUsage {
  const usage = payload.usage;
  if (!isRecord(usage)) {
    return {};
  }
  return {
    promptTokens: optionalNumber(usage.prompt_tokens),
    completionTokens: optionalNumber(usage.completion_tokens),
    costUsd: optionalNumber(usage.cost),
  };
}

function firstChoice(payload: Record<string, unknown>): Record<string, unknown> | null {
  const first: unknown = Array.isArray(payload.choices) ? payload.choices[0] : undefined;
  return isRecord(first) ? first : null;
}

function readContent(payload: Record<string, unknown>): string | null {
  const message = firstChoice(payload)?.message;
  return isRecord(message) && typeof message.content === "string" ? message.content : null;
}

/** End reasons that mean the answer is cut off, filtered or failed. Unknown values are accepted. */
const FAILED_FINISH_REASONS: ReadonlySet<unknown> = new Set(["length", "content_filter", "error"]);

/** True when the provider marks the answer as failed, even if its content is valid JSON. */
function endedBadly(payload: Record<string, unknown>): boolean {
  const choice = firstChoice(payload);
  return choice !== null && (FAILED_FINISH_REASONS.has(choice.finish_reason) || isRecord(choice.error));
}

/** Short diagnostic from an OpenRouter payload for logs: its error messages and finish_reason, never the content. */
function describeUpstream(payload: unknown): string {
  if (!isRecord(payload)) {
    return "";
  }
  const parts: string[] = [];
  const choice = firstChoice(payload);
  for (const error of [payload.error, choice?.error]) {
    if (isRecord(error) && typeof error.message === "string") {
      parts.push(`error: ${error.message.slice(0, 200)}`);
    }
  }
  const finishReason = choice?.finish_reason;
  if (typeof finishReason === "string") {
    parts.push(`finish_reason: ${finishReason}`);
  }
  return parts.length ? ` (${parts.join("; ")})` : "";
}

/** One part of a multimodal user message (OpenAI-compatible chat format). */
export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

interface StructuredJsonRequest {
  model: AiModelId;
  apiKey: string;
  baseUrl?: string;
  system: string;
  /** Plain text, or text and image parts for a vision call. */
  user: string | ContentPart[];
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface StructuredJsonResult {
  parsed: unknown;
  model: string;
  durationMs: number;
  usage: GenerationUsage;
}

/**
 * One OpenRouter chat call with a strict JSON-schema response: the timeout, error typing, model echo and usage
 * live here for every AI feature. Returns the parsed message content, not yet validated against the schema.
 */
async function requestStructuredJson(opts: StructuredJsonRequest): Promise<StructuredJsonResult> {
  const fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  // Overridden only by Playwright runs (OPENROUTER_BASE_URL), which must not reach the paid API.
  const url = opts.baseUrl ? `${opts.baseUrl}/chat/completions` : OPENROUTER_URL;
  const started = Date.now();

  let payload: unknown;
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": APP_URL,
        "X-Title": APP_TITLE,
      },
      body: JSON.stringify({
        model: opts.model,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: opts.schemaName, strict: true, schema: opts.schema },
        },
        max_tokens: opts.maxTokens,
        temperature: TEMPERATURE,
        usage: { include: true },
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    if (!response.ok) {
      const errorBody: unknown = await response.json().catch(() => null);
      throw new UpstreamError(`OpenRouter responded with HTTP ${response.status}${describeUpstream(errorBody)}`, {
        status: response.status,
      });
    }
    payload = await response.json();
  } catch (error) {
    if (error instanceof UpstreamError) {
      throw error;
    }
    if (isAbortError(error)) {
      throw new UpstreamTimeoutError("OpenRouter request timed out", { cause: error });
    }
    throw new UpstreamError("OpenRouter request failed", { cause: error });
  }
  const durationMs = Date.now() - started;

  if (!isRecord(payload)) {
    throw new UpstreamError("OpenRouter response is not a JSON object");
  }
  if (endedBadly(payload)) {
    throw new UpstreamError(`Model did not finish its answer${describeUpstream(payload)}`);
  }
  const content = readContent(payload);
  if (content === null) {
    throw new UpstreamError(`OpenRouter response has no message content${describeUpstream(payload)}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new UpstreamError(`Model message content is not JSON${describeUpstream(payload)}`, { cause: error });
  }

  return {
    parsed,
    model: typeof payload.model === "string" ? payload.model : opts.model,
    durationMs,
    usage: readUsage(payload),
  };
}

/** Sends the lesson text to OpenRouter and returns validated flashcard proposals with measurement data. */
export async function generateProposals(opts: GenerateProposalsOptions): Promise<GenerationResult> {
  const result = await requestStructuredJson({
    model: opts.model,
    apiKey: opts.apiKey,
    baseUrl: opts.baseUrl,
    system: SYSTEM_PROMPT,
    user: `Lesson text:\n\n${opts.text}`,
    schemaName: "flashcard_proposals",
    schema: PROPOSALS_JSON_SCHEMA,
    maxTokens: MAX_TOKENS,
    fetchImpl: opts.fetchImpl,
    timeoutMs: opts.timeoutMs,
  });
  const { proposals, dropped, invalid } = parseProposals(result.parsed);
  return { proposals, dropped, invalid, model: result.model, durationMs: result.durationMs, usage: result.usage };
}

export interface FillWordOptions {
  /** The typed word, already whitespace-normalised by `wordFillInputSchema`. */
  word: string;
  context?: string;
  model: AiModelId;
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface FillWordResult {
  proposal: Proposal;
  model: string;
  durationMs: number;
  usage: GenerationUsage;
}

/** Fills one flashcard from a word and an optional context sentence (S-04, FR-006). */
export async function fillWord(opts: FillWordOptions): Promise<FillWordResult> {
  const result = await requestStructuredJson({
    model: opts.model,
    apiKey: opts.apiKey,
    baseUrl: opts.baseUrl,
    system: WORD_FILL_SYSTEM_PROMPT,
    user: wordFillUserMessage({ word: opts.word, context: opts.context }),
    schemaName: "word_fill",
    schema: WORD_FILL_JSON_SCHEMA,
    maxTokens: WORD_FILL_MAX_TOKENS,
    fetchImpl: opts.fetchImpl,
    timeoutMs: opts.timeoutMs,
  });
  return {
    proposal: parseWordFill(result.parsed),
    model: result.model,
    durationMs: result.durationMs,
    usage: result.usage,
  };
}

export interface TranscribePageOptions {
  /** One page as a base64 JPEG data URL, already validated by `pageImageSchema`. */
  image: string;
  model: AiModelId;
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface TranscribePageResult {
  text: string;
  unreadable: boolean;
  model: string;
  durationMs: number;
  usage: GenerationUsage;
}

/** Transcribes the English lesson text of one scanned page image (S-10, FR-017). */
export async function transcribePage(opts: TranscribePageOptions): Promise<TranscribePageResult> {
  const result = await requestStructuredJson({
    model: opts.model,
    apiKey: opts.apiKey,
    baseUrl: opts.baseUrl,
    system: PAGE_TEXT_SYSTEM_PROMPT,
    user: [
      { type: "text", text: "Transcribe this lesson page." },
      { type: "image_url", image_url: { url: opts.image } },
    ],
    schemaName: "page_text",
    schema: PAGE_TEXT_JSON_SCHEMA,
    maxTokens: PAGE_TEXT_MAX_TOKENS,
    fetchImpl: opts.fetchImpl,
    timeoutMs: opts.timeoutMs,
  });
  const { text, unreadable } = parsePageText(result.parsed);
  return { text, unreadable, model: result.model, durationMs: result.durationMs, usage: result.usage };
}
