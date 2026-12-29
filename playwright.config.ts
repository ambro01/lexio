import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// E2E_USERNAME and E2E_PASSWORD come from the gitignored .env. In CI the file is absent and the job sets them.
if (existsSync(".env")) process.loadEnvFile(".env");

// Not 4321, so that a running `astro dev` is never tested by mistake. E2E_PORT overrides it when 4331 is taken.
const PORT = Number(process.env.E2E_PORT ?? 4331);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  // Never open the report by itself: serving it would keep a failed run from exiting.
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/user.json" },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    // Stop `astro dev` first: the build breaks its Vite cache.
    command: `npm run build && npm run preview -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Undocumented: keeps `astro preview` in the foreground when an AI agent runs it, so Playwright can stop it.
    env: { ASTRO_PREVIEW_BACKGROUND: "1" },
  },
});
