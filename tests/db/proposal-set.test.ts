// Integration test (test plan risk #1): a reviewed set goes schema → toAcceptSetItems → accept_proposal_set and
// leaves exactly the collection and outcome records the PRD describes (FR-004, FR-005, FR-013, S-07).
// Expected values are literals from the PRD and the accept_proposal_set contract, never production helpers.
import { beforeAll, describe, expect, it } from "vitest";
import { getQualityStats } from "@/lib/services/stats.service";
import { acceptProposalSet, FlashcardStoreError } from "@/lib/services/flashcards.service";
import type { ProposalOutcome } from "@/types";
import {
  acceptBody,
  acceptedItem,
  lessonBody,
  ownCardCount,
  ownCards,
  ownOutcomeCount,
  ownOutcomesByTag,
  proposal,
  rejectedItem,
  signUpUser,
  TEST_MODEL,
  type OwnOutcomeRow,
  type TestUser,
} from "./support";

/** Outcome rows without the set id, in a stable order for comparison. */
function byWordAndOutcome(rows: OwnOutcomeRow[]): Omit<OwnOutcomeRow, "set_id">[] {
  return rows
    .map(({ set_id: _setId, ...row }) => row)
    .sort((a, b) => a.word.localeCompare(b.word) || a.outcome.localeCompare(b.outcome));
}

describe("mixed lesson set", () => {
  const L0 = "Lesson 0";
  const L1 = "Lesson 1";
  let user: TestUser;
  let result: Awaited<ReturnType<typeof acceptBody>>;

  beforeAll(async () => {
    user = await signUpUser("db-set-mixed");
    // L0 puts "run out" in the collection with its default translation.
    await acceptBody(user.client, lessonBody(L0, [acceptedItem(proposal("run out"))]));

    result = await acceptBody(
      user.client,
      lessonBody(L1, [
        acceptedItem(proposal("give up")),
        // Already in the collection; the AI original differs from the stored card.
        acceptedItem(proposal("run out", { translation: "wyczerpać się" }), { inCollection: true }),
        acceptedItem(proposal("take off"), { final: { translation: "startować" } }),
        rejectedItem(proposal("look up"), "reject_known"),
        rejectedItem(proposal("go on"), "reject_too_easy"),
        rejectedItem(proposal("put off"), "reject_wrong"),
      ]),
    );
  });

  it("returns 2 created, 1 merged, 3 rejected", () => {
    expect(result).toEqual({ created: 2, merged: 1, rejected: 3 });
  });

  it("the collection holds exactly the accepted words; the merged card keeps its content and gains the tag", async () => {
    expect(await ownCards(user.client)).toEqual([
      { word: "give up", translation: "tłumaczenie give up", tags: [L1] },
      { word: "run out", translation: "tłumaczenie run out", tags: [L0, L1] },
      { word: "take off", translation: "startować", tags: [L1] },
    ]);
  });

  it("L1 has one outcome row per proposal, sharing one set_id, with the PRD outcome mapping", async () => {
    const rows = await ownOutcomesByTag(user.client, L1);

    expect(rows).toHaveLength(6);
    expect(new Set(rows.map((row) => row.set_id)).size).toBe(1);
    const common = { source: "lesson", tag_name: L1, model: TEST_MODEL };
    expect(byWordAndOutcome(rows)).toEqual([
      { ...common, word: "give up", outcome: "accepted_unchanged", merged: false },
      { ...common, word: "go on", outcome: "rejected_too_easy", merged: false },
      { ...common, word: "look up", outcome: "rejected_known", merged: false },
      { ...common, word: "put off", outcome: "rejected_wrong", merged: false },
      { ...common, word: "run out", outcome: "accepted_unchanged", merged: true },
      { ...common, word: "take off", outcome: "accepted_corrected", merged: false },
    ]);
  });

  it("the lesson rate counts merged and corrected accepts and leaves out known / too easy", async () => {
    const stats = await getQualityStats(user.client);

    // rate = (unchanged + corrected) / (unchanged + corrected + wrong)
    //      = (L0: 1 unchanged; L1: 2 unchanged + 1 corrected) / (4 accepted + L1: 1 wrong) = (3 + 1) / (3 + 1 + 1)
    expect(stats.lesson.all.rate).toBe(4 / 5);
  });
});

describe("duplicate word in one set (pinned current behaviour)", () => {
  const tag = "Duplicate lesson";
  let user: TestUser;
  let result: Awaited<ReturnType<typeof acceptBody>>;

  beforeAll(async () => {
    user = await signUpUser("db-set-duplicate");
    result = await acceptBody(
      user.client,
      lessonBody(tag, [
        acceptedItem(proposal("Give up", { translation: "poddać się" })),
        acceptedItem(proposal("give up", { translation: "zrezygnować" })),
      ]),
    );
  });

  it("the second item merges into the card the first created", () => {
    expect(result).toEqual({ created: 1, merged: 1, rejected: 0 });
  });

  it("one card with the first item's content", async () => {
    expect(await ownCards(user.client)).toEqual([{ word: "Give up", translation: "poddać się", tags: [tag] }]);
  });

  it("two outcome rows, the second merged", async () => {
    const rows = await ownOutcomesByTag(user.client, tag);

    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.word === "Give up")).toMatchObject({ outcome: "accepted_unchanged", merged: false });
    expect(rows.find((row) => row.word === "give up")).toMatchObject({ outcome: "accepted_unchanged", merged: true });
  });

  it("both accepts count toward the rate", async () => {
    const stats = await getQualityStats(user.client);

    // rate = (unchanged + corrected) / (unchanged + corrected + wrong) = (2 + 0) / (2 + 0 + 0)
    expect(stats.lesson.all.rate).toBe(2 / 2);
    expect(stats.lesson.all.accepted).toBe(2);
  });
});

describe("rollback", () => {
  let user: TestUser;

  beforeAll(async () => {
    user = await signUpUser("db-set-rollback");
  });

  it("an unknown outcome fails the whole set with 22023 and stores nothing", async () => {
    const cardsBefore = await ownCardCount(user.client);
    const outcomesBefore = await ownOutcomeCount(user.client);
    const content = { additionalMeanings: [], exampleSentence: "", cefr: "B1" as const };

    const attempt = acceptProposalSet(user.client, {
      tagName: "Rollback lesson",
      model: TEST_MODEL,
      source: "lesson",
      items: [
        { ...content, word: "set off", translation: "wyruszyć", outcome: "accepted_unchanged" },
        // Cast past the type: the database is the last line of defence against an unknown outcome.
        { ...content, word: "carry on", translation: "kontynuować", outcome: "accepted_maybe" as ProposalOutcome },
      ],
    });

    await expect(attempt).rejects.toThrow(FlashcardStoreError);
    await expect(attempt).rejects.toThrow(/22023/);
    expect(await ownCardCount(user.client)).toBe(cardsBefore);
    expect(await ownOutcomeCount(user.client)).toBe(outcomesBefore);
  });
});
