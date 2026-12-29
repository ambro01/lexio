import { dropKnownWords } from "@/lib/ai/known-words";
import type { AiModelId } from "@/lib/ai/models";
import { InvalidModelOutputError, type Proposal } from "@/lib/ai/proposals";
import {
  UpstreamError,
  UpstreamTimeoutError,
  generateProposals,
  type GenerationResult,
} from "@/lib/services/ai-generation.service";
import {
  findExistingWordKeys,
  findKnownWordKeys,
  toKey,
  type FlashcardsClient,
} from "@/lib/services/flashcards.service";
import type { Lookup } from "@/lib/services/model-resolution";
import type { ReviewProposal } from "@/types";

export interface LessonProposalsOptions {
  text: string;
  model: AiModelId;
  apiKey: string;
  baseUrl?: string;
  /** `null` when Supabase is not configured: both lookups are then reported as "unavailable". */
  client: FlashcardsClient | null;
  fetchImpl?: typeof fetch;
}

export interface LessonProposalsResult extends Omit<GenerationResult, "proposals"> {
  proposals: ReviewProposal[];
  /** Proposals dropped because the user once rejected the word as known or too easy. */
  skippedKnown: number;
  /** When not "ok", no proposal was checked against the known words. */
  knownLookup: Lookup;
  inCollectionLookup: Lookup;
}

/**
 * Drops proposals for words the user rejected earlier as known or too easy (FR-015).
 * Never throws: when the lookup is unavailable or fails, every proposal is kept.
 */
async function skipKnownWords(
  proposals: Proposal[],
  client: FlashcardsClient | null,
): Promise<{ proposals: Proposal[]; skipped: number; lookup: Lookup }> {
  if (!client) {
    return { proposals, skipped: 0, lookup: "unavailable" };
  }
  try {
    const known = await findKnownWordKeys(
      client,
      proposals.map((proposal) => proposal.word),
    );
    const { kept, skipped } = dropKnownWords(proposals, known);
    return { proposals: kept, skipped, lookup: "ok" };
  } catch {
    return { proposals, skipped: 0, lookup: "failed" };
  }
}

/** Marks proposals whose word the user already has. Never throws: a paid generation must not fail here. */
async function markInCollection(
  proposals: Proposal[],
  client: FlashcardsClient | null,
): Promise<{ proposals: ReviewProposal[]; lookup: Lookup }> {
  let existing = new Set<string>();
  let lookup: Lookup = "ok";
  if (!client) {
    lookup = "unavailable";
  } else {
    try {
      existing = await findExistingWordKeys(
        client,
        proposals.map((proposal) => proposal.word),
      );
    } catch {
      lookup = "failed";
    }
  }
  return {
    proposals: proposals.map((proposal) => ({ ...proposal, inCollection: existing.has(toKey(proposal.word)) })),
    lookup,
  };
}

/** Generates a lesson's proposals, skips known words and marks collection words. Generation errors pass through. */
export async function generateLessonProposals(opts: LessonProposalsOptions): Promise<LessonProposalsResult> {
  const { client, ...generation } = opts;
  const result = await generateProposals(generation);
  const filtered = await skipKnownWords(result.proposals, client);
  const marked = await markInCollection(filtered.proposals, client);
  return {
    ...result,
    proposals: marked.proposals,
    skippedKnown: filtered.skipped,
    knownLookup: filtered.lookup,
    inCollectionLookup: marked.lookup,
  };
}

export interface GenerationFailure {
  status: 502 | 504;
  body: { error: string; message: string };
}

/** The response for a failed generation, or `null` for an error that is not a generation failure. */
export function generationFailure(error: unknown): GenerationFailure | null {
  if (error instanceof UpstreamTimeoutError) {
    return { status: 504, body: { error: "timeout", message: "Generowanie trwało zbyt długo. Spróbuj ponownie." } };
  }
  if (error instanceof UpstreamError || error instanceof InvalidModelOutputError) {
    return {
      status: 502,
      body: { error: "upstream", message: "Model AI nie odpowiedział poprawnie. Spróbuj ponownie." },
    };
  }
  return null;
}
