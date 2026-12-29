import { expect, test as setup } from "@playwright/test";

const authFile = "playwright/.auth/user.json";

setup("sign in once and save the session", async ({ page }) => {
  const username = process.env.E2E_USERNAME;
  const password = process.env.E2E_PASSWORD;
  if (!username || !password) {
    throw new Error("Set E2E_USERNAME and E2E_PASSWORD (see context/foundation/test-stack.md, ## E2E)");
  }

  await page.goto("/auth/signin");
  // The form is a React island: input typed before it hydrates is lost. Signing in twice changes nothing, so
  // retry until the submit leaves the page. Clear first: re-filling the same value fires no change event.
  await expect(async () => {
    const email = page.getByLabel("Email");
    // Exact: "Pokaż hasło" (the visibility toggle) matches too.
    const passwordField = page.getByLabel("Hasło", { exact: true });
    await email.fill("");
    await email.fill(username);
    await passwordField.fill("");
    await passwordField.fill(password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await page.waitForURL("/dashboard", { timeout: 5_000 });
  }).toPass({ timeout: 25_000 });
  await expect(page.getByRole("button", { name: "Wyloguj" })).toBeVisible();

  await page.context().storageState({ path: authFile });
});
