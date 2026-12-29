import type { APIRoute } from "astro";
import { OPENROUTER_API_KEY, OPENROUTER_BASE_URL } from "astro:env/server";
import { z } from "zod";
import { isAiModelId } from "@/lib/ai/models";
import { MAX_INPUT_CHARS, MAX_INPUT_WORDS, validateInput } from "@/lib/ai/proposals";
import { generateLessonProposals, generationFailure } from "@/lib/services/lesson-proposals.service";
import { resolveProfileModel } from "@/lib/services/model-resolution";
import { createClient } from "@/lib/supabase";
import type { GenerationMeta } from "@/types";

// Hard ceiling well above the 30,000-char input cap: keeps parsing and word counting cheap on the 10 ms CPU budget.
const MAX_TEXT_CHARS = MAX_INPUT_CHARS * 10;
const MAX_BODY_BYTES = MAX_TEXT_CHARS * 4;

const requestSchema = z.object({
  text: z.string().max(MAX_TEXT_CHARS),
  model: z.string().optional(),
});

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function logGeneration(fields: Record<string, unknown>): void {
  // One structured line per call for Workers logs; never log the lesson text.
  // eslint-disable-next-line no-console -- intentional observability log
  console.log(JSON.stringify({ event: "ai_generation", ...fields }));
}

export const POST: APIRoute = async ({ request, locals, cookies }) => {
  if (!locals.user) {
    return json(401, { error: "unauthorized", message: "Zaloguj się, aby generować fiszki." });
  }

  // Explicit JSON-only contract: cross-site form/text posts never reach the parser.
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json(415, { error: "bad_request", message: "Nieprawidłowe żądanie." });
  }

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return json(400, { error: "too_long", message: `Tekst jest za długi — limit to ${String(MAX_INPUT_WORDS)} słów.` });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "bad_request", message: "Nieprawidłowe żądanie." });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return json(400, { error: "bad_request", message: "Nieprawidłowe żądanie." });
  }

  // An explicit model (e.g. the measurement script) wins and must be configured; otherwise the profile decides.
  const requestedModel = parsed.data.model;
  if (requestedModel !== undefined && !isAiModelId(requestedModel)) {
    return json(400, { error: "unknown_model", message: "Nieznany model AI." });
  }

  const input = validateInput(parsed.data.text);
  if (!input.ok) {
    return input.code === "empty"
      ? json(400, { error: "empty", message: "Wklej tekst lekcji." })
      : json(400, {
          error: "too_long",
          message: `Tekst ma ${String(input.words)} słów — limit to ${String(MAX_INPUT_WORDS)}.`,
        });
  }

  if (!OPENROUTER_API_KEY) {
    return json(503, { error: "not_configured", message: "Generowanie AI nie jest skonfigurowane." });
  }

  // One client for the profile read, the known-words lookup and the collection lookup.
  const client = createClient(request.headers, cookies);
  const { model, modelSource, profileLookup } = isAiModelId(requestedModel)
    ? { model: requestedModel, modelSource: "request" as const, profileLookup: undefined }
    : await resolveProfileModel(client);

  const started = Date.now();
  try {
    const result = await generateLessonProposals({
      text: input.text,
      model,
      apiKey: OPENROUTER_API_KEY,
      baseUrl: OPENROUTER_BASE_URL,
      client,
    });
    logGeneration({
      status: 200,
      model: result.model,
      modelSource,
      profileLookup,
      durationMs: result.durationMs,
      inputWords: input.words,
      proposalCount: result.proposals.length,
      droppedCount: result.dropped,
      invalidCount: result.invalid,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      inCollectionCount: result.proposals.filter((proposal) => proposal.inCollection).length,
      inCollectionLookup: result.inCollectionLookup,
      skippedKnownCount: result.skippedKnown,
      knownLookup: result.knownLookup,
    });
    const meta: GenerationMeta = {
      model: result.model,
      durationMs: result.durationMs,
      inputWords: input.words,
      dropped: result.dropped,
      invalid: result.invalid,
      skippedKnown: result.skippedKnown,
      knownLookup: result.knownLookup,
      usage: result.usage,
    };
    return json(200, { proposals: result.proposals, meta });
  } catch (error) {
    const failure = generationFailure(error);
    if (!failure) {
      throw error;
    }
    logGeneration({
      status: failure.status,
      model,
      modelSource,
      profileLookup,
      durationMs: Date.now() - started,
      inputWords: input.words,
      reason: failure.status === 502 && error instanceof Error ? error.message : undefined,
    });
    return json(failure.status, failure.body);
  }
};
