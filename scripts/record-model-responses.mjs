// Records one real OpenRouter response per configured model for the contract tests (tests/fixtures/openrouter/).
// Each run makes one small paid call per model. Re-run it after changing AI_MODELS, the prompt or the schema:
//   npm run record:responses
// Needs OPENROUTER_API_KEY in the environment or .env. Optional: MODELS (comma list, default all configured models).
// Only response bodies are saved: never the request, its headers or the key.

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";

const ROOT = new URL("../", import.meta.url);
const OUT_DIR = new URL("tests/fixtures/openrouter/", ROOT);

// src/ uses the "@/" alias without extensions, which plain Node does not resolve.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(
      specifier.startsWith("@/") ? new URL(`src/${specifier.slice(2)}.ts`, ROOT).href : specifier,
      context,
    );
  },
});

const { AI_MODELS, isAiModelId } = await import("../src/lib/ai/models.ts");
// The app's own function sends the request, so a recording always matches what the app asks for.
const { generateProposals } = await import("../src/lib/services/ai-generation.service.ts");

const envFile = new URL(".env", ROOT);
if (!process.env.OPENROUTER_API_KEY && existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  console.error("Set OPENROUTER_API_KEY in the environment or in .env.");
  process.exit(2);
}

const models = process.env.MODELS
  ? process.env.MODELS.split(",")
      .map((model) => model.trim())
      .filter(Boolean)
  : AI_MODELS.map((model) => model.id);
const unknown = models.filter((model) => !isAiModelId(model));
if (unknown.length > 0) {
  console.error(`Not in AI_MODELS: ${unknown.join(", ")}`);
  process.exit(2);
}

const text = (await readFile(new URL("./fixtures/lesson-short.txt", import.meta.url), "utf8")).trim();
await mkdir(OUT_DIR, { recursive: true });

async function record(model) {
  let body;
  const fetchImpl = async (input, init) => {
    const response = await fetch(input, init);
    body = await response
      .clone()
      .json()
      .catch(() => undefined);
    return response;
  };
  // Rejects when the app would refuse the response, so a bad answer is never saved as a recording.
  const result = await generateProposals({ text, model, apiKey, fetchImpl });
  const file = `${model.replaceAll("/", "__")}.json`;
  await writeFile(new URL(file, OUT_DIR), `${JSON.stringify(body, null, 2)}\n`);
  return { file, result, finishReason: body?.choices?.[0]?.finish_reason };
}

const outcomes = await Promise.allSettled(models.map(record));
let failed = 0;
outcomes.forEach((outcome, index) => {
  if (outcome.status === "rejected") {
    failed++;
    console.error(`FAIL ${models[index]}: ${outcome.reason?.message ?? String(outcome.reason)}`);
    return;
  }
  const { file, result, finishReason } = outcome.value;
  console.log(
    `OK   ${models[index]} → ${file}: ${result.proposals.length} proposals, ${result.dropped} dropped, ` +
      `finish_reason ${finishReason}, ${result.durationMs} ms, ${result.usage.costUsd ?? "?"} USD`,
  );
});
process.exit(failed > 0 ? 1 : 0);
