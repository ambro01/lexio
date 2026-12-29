// risk: context/foundation/test-plan.md #1 - accepting a reviewed lesson leaves the collection wrong.
// facet: the review lives only in the browser (localStorage) until it is accepted, so a reload can lose the
// decisions and save the AI's original set. Set acceptance in the database is covered by tests/db/proposal-set.test.ts.
// seed: tests/e2e/seed.spec.ts
// real: sign-in, routing, API, database. mocked: OpenRouter (tests/e2e/mocks/openrouter-mock.ts).
import { expect, test } from "@playwright/test";
import { connectLocalDb } from "./local-db";

test.describe("risk #1: an accepted lesson matches the review", () => {
  let db: ReturnType<typeof connectLocalDb>;
  let runId: string;

  // Connecting first means that a run against a non-local database stops before it writes anything.
  test.beforeEach(() => {
    db = connectLocalDb();
    runId = String(Date.now());
    test.info().annotations.push({ type: "test-data", description: runId });
  });

  test.afterEach(async () => {
    await db.deleteRun(runId);
  });

  test("a correction and a rejection made before a reload decide what is saved", async ({ page }) => {
    const tag = `Lekcja ${runId}`;
    // The mock proposes every lesson word that starts with "e2e".
    const kept = `e2ekept${runId}`;
    const rejected = `e2erejected${runId}`;
    const correction = `poprawione ${runId}`;

    // Generate a lesson with two proposals. The form renders only after hydration, so no input is lost.
    await page.goto("/generate");
    await page.getByLabel("Tag lekcji").fill(tag);
    await page.getByLabel("Tekst lekcji").fill(`We learned ${kept} and ${rejected} today.`);
    await page.getByRole("button", { name: "Generuj" }).click();

    // Correct the translation of the first proposal.
    const keptProposal = page.getByRole("listitem").filter({ hasText: kept });
    await keptProposal.getByRole("button", { name: "Edytuj" }).click();
    await keptProposal.getByLabel("Tłumaczenie").fill(correction);
    await keptProposal.getByRole("button", { name: "Gotowe" }).click();

    // Reject the second one.
    const rejectedProposal = page.getByRole("listitem").filter({ hasText: rejected });
    await rejectedProposal.getByRole("button", { name: "Znam / nieprzydatne" }).click();
    await expect(rejectedProposal.getByRole("button", { name: "Cofnij" })).toBeVisible();

    // Reload in the middle of the review: both decisions are still there.
    await page.reload();
    await expect(keptProposal.getByText(correction)).toBeVisible();
    await expect(rejectedProposal.getByRole("button", { name: "Cofnij" })).toBeVisible();

    // Accept the set.
    await page.getByRole("button", { name: "Akceptuj zestaw" }).click();
    await expect(page.getByText(`Zapisano lekcję „${tag}”.`)).toBeVisible();

    // The collection has the corrected card with the lesson tag, and not the rejected word.
    await page.goto("/collection");
    const savedCard = page.getByRole("listitem").filter({ hasText: kept });
    await expect(savedCard.getByText(correction)).toBeVisible();
    await expect(savedCard.getByRole("button", { name: `Usuń tag ${tag}` })).toBeVisible();
    await expect(page.getByText(rejected)).toBeHidden();
  });
});
