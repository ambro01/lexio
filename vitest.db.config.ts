import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// DB integration + contract suite (`npm run test:db`): runs against a local Supabase built from the migrations
// (SUPABASE_URL / SUPABASE_KEY from `npx supabase status -o env`). Never picked up by `npm test`.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["tests/db/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // One signed-up user per file, or per scenario when it needs its own history; sequential files keep the run under the local auth sign-up rate limit.
    fileParallelism: false,
  },
});
