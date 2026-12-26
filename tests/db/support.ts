// Shared setup for the DB integration + contract suite (`npm run test:db`): env, clients, users and request
// builders. Follows scripts/check-rls.mjs: anon-key clients, one signed-up user per test file, no cleanup (each run
// uses unique e-mails on a throwaway local stack).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/db/database.types";
import { acceptRequestSchema, toAcceptSetItems, type AcceptRequestBody } from "@/lib/ai/outcomes";
import { acceptProposalSet } from "@/lib/services/flashcards.service";
import type { AcceptSetResult, ProposalOutcome, ProposalSource } from "@/types";

export type DbClient = SupabaseClient<Database>;

function requireEnv(): { url: string; key: string } {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  // A required gate must fail, never skip: without a database there is nothing to test.
  if (!url || !key) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_KEY must be set for the DB suite: start the local stack and take API_URL / ANON_KEY " +
        "from `npx supabase status -o env`.",
    );
  }
  return { url, key };
}

const env = requireEnv();
const TEST_PASSWORD = "Db-Suite-Passw0rd!";
const DAY_MS = 24 * 60 * 60 * 1000;

/** The model name every test set is recorded with, unless a test passes another. */
export const TEST_MODEL = "db-suite-model";

export function newClient(): DbClient {
  return createClient<Database>(env.url, env.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export interface TestUser {
  client: DbClient;
  userId: string;
}

/** Signs up a fresh user (unique e-mail per call) and returns a client signed in as that user. */
export async function signUpUser(label: string): Promise<TestUser> {
  const client = newClient();
  const email = `${label}-${String(Date.now())}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const { data, error } = await client.auth.signUp({ email, password: TEST_PASSWORD });
  if (error) {
    throw new Error(`sign-up ${email}: ${error.message}`);
  }
  if (!data.session || !data.user) {
    throw new Error(`sign-up ${email}: no session returned (is email confirmation on?)`);
  }
  return { client, userId: data.user.id };
}

// ---------------------------------------------------------------------------
// Request builders: describe a reviewed set in PRD terms (decision, AI original, inCollection, final content).
// ---------------------------------------------------------------------------

export type ItemBody = AcceptRequestBody["items"][number];
export type OriginalBody = ItemBody["original"];
export type FinalBody = NonNullable<ItemBody["final"]>;
export type RejectDecision = Exclude<ItemBody["decision"], "accept">;

/** The AI original of a proposal; the translation defaults to `tłumaczenie <word>`. */
export function proposal(word: string, overrides: Partial<OriginalBody> = {}): OriginalBody {
  return {
    word,
    translation: `tłumaczenie ${word}`,
    additionalMeanings: [],
    exampleSentence: "",
    cefr: "B1",
    ...overrides,
  };
}

/** The editable content of an original, as the review sends it back when nothing was edited. */
export function contentOf(original: OriginalBody): FinalBody {
  return {
    word: original.word,
    translation: original.translation,
    additionalMeanings: original.additionalMeanings,
    exampleSentence: original.exampleSentence,
  };
}

/** An accepted proposal: `final` defaults to the unedited original, `inCollection` to false. */
export function acceptedItem(
  original: OriginalBody,
  { final, inCollection = false }: { final?: Partial<FinalBody>; inCollection?: boolean } = {},
): ItemBody {
  return { decision: "accept", original, inCollection, final: { ...contentOf(original), ...final } };
}

/** A rejected proposal: "Znam / nieprzydatne" (reject_known), "Błędne" (reject_wrong), "Za łatwe" (reject_too_easy). */
export function rejectedItem(
  original: OriginalBody,
  decision: RejectDecision,
  { inCollection = false }: { inCollection?: boolean } = {},
): ItemBody {
  return { decision, original, inCollection };
}

/** A lesson set body as the review page posts it to `POST /api/proposal-sets`. */
export function lessonBody(tagName: string, items: ItemBody[], model: string = TEST_MODEL): AcceptRequestBody {
  return { source: "lesson", tagName, model, items };
}

/** Runs a client body through the same chain as the endpoint: schema → `toAcceptSetItems` → `acceptProposalSet`. */
export async function acceptBody(client: DbClient, body: AcceptRequestBody): Promise<AcceptSetResult> {
  const request = acceptRequestSchema.parse(body);
  return acceptProposalSet(client, {
    tagName: request.tagName,
    model: request.model,
    items: toAcceptSetItems(request),
    source: request.source,
  });
}

// ---------------------------------------------------------------------------
// Backdated outcome rows
// ---------------------------------------------------------------------------

export interface OutcomeRowInput {
  word: string;
  outcome: ProposalOutcome;
  model: string | null;
  source?: ProposalSource;
  tagName?: string | null;
  merged?: boolean;
}

/**
 * TEST-ONLY exception to the AGENTS.md rule "write outcome records only through accept_proposal_set": inserts one
 * `proposal_outcomes` row directly, as the signed-in test user (the insert-own policy allows it), with
 * `created_at = now - daysAgo days`. This is the only way to get `recent = false` rows or a row without a model.
 * Keep every such insert in this helper; never copy it into `src/`.
 */
export async function insertBackdatedOutcome(client: DbClient, row: OutcomeRowInput, daysAgo: number): Promise<void> {
  const { error } = await client.from("proposal_outcomes").insert({
    set_id: crypto.randomUUID(),
    word: row.word,
    outcome: row.outcome,
    model: row.model,
    source: row.source ?? "lesson",
    tag_name: row.tagName ?? null,
    merged: row.merged ?? false,
    created_at: new Date(Date.now() - daysAgo * DAY_MS).toISOString(),
  });
  if (error) {
    throw new Error(`backdated outcome insert failed: ${error.code} ${error.message}`);
  }
}

/** The number of the user's own `proposal_outcomes` rows (RLS: select-own). */
export async function ownOutcomeCount(client: DbClient): Promise<number> {
  const { count, error } = await client.from("proposal_outcomes").select("*", { count: "exact", head: true });
  if (error) {
    throw new Error(`outcome count failed: ${error.code} ${error.message}`);
  }
  if (count === null) {
    throw new Error("outcome count returned no count");
  }
  return count;
}
