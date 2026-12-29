import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/db/database.types";

interface StackStatus {
  API_URL: string;
  SERVICE_ROLE_KEY: string;
}

/**
 * Admin access to the local Supabase, only for cleanup: users cannot delete their `proposal_outcomes` rows.
 * The key is read from the running stack and never stored. Throws when the app under test uses another database.
 */
export function connectLocalDb() {
  const output = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const status = JSON.parse(output) as StackStatus;
  if (process.env.SUPABASE_URL !== status.API_URL) {
    throw new Error("E2E tests write data: SUPABASE_URL in .env must be the local stack (npx supabase status)");
  }
  const client = createClient<Database>(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  return {
    /** Deletes every card, tag and outcome whose word or name contains `runId`. */
    async deleteRun(runId: string) {
      const pattern = `%${runId}%`;
      const results = await Promise.all([
        client.from("flashcards").delete().like("word", pattern),
        client.from("tags").delete().like("name", pattern),
        client.from("proposal_outcomes").delete().like("word", pattern),
      ]);
      for (const { error } of results) {
        if (error) throw new Error(`Cleanup of ${runId} failed: ${error.message}`);
      }
    },
  };
}
