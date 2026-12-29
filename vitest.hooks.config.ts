import { defineConfig } from "vitest/config";

// Proof that the agent hooks in .claude/hooks work (`npm run test:hooks`). Never picked up by `npm test`.
export default defineConfig({
  test: {
    include: ["scripts/__tests__/**/*.test.mjs"],
    testTimeout: 60_000,
    // Every case spawns git and Node processes.
    maxConcurrency: 4,
  },
});
