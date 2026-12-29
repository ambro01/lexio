// Seed: the pattern every generated E2E test copies.
// Risk: auth-gate (chosen by the user; not in context/foundation/test-plan.md) - a signed-out visitor
// opens a protected page and sees the collection instead of the sign-in form.
import { expect, test } from "@playwright/test";

// This risk is the signed-out path, so drop the session saved by auth.setup.ts. Other specs keep it.
test.use({ storageState: { cookies: [], origins: [] } });

test("auth-gate: signed-out visitor to the collection gets the sign-in form", async ({ page }) => {
  await page.goto("/collection");

  await expect(page).toHaveURL("/auth/signin");
  await expect(page.getByRole("heading", { name: "Logowanie" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Zaloguj się" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kolekcja" })).toBeHidden();

  // No cleanup: the test creates no data. A test that does must delete it here and assert the deletion.
});
