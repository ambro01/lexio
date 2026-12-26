// Integration test (test plan risk #6): getQualityStats on a known outcome set equals the PRD formula computed by hand.
// PRD Success Criteria: rate = (accepted unchanged + accepted corrected) ÷ (accepted unchanged + accepted corrected +
// rejected "Błędne"); "Znam / nieprzydatne" and "Za łatwe" are left out and counted apart. Expected values are
// literal fractions with the formula on the fixture counts; never computed with production helpers.
import { beforeAll, describe, expect, it } from "vitest";
import { getQualityStats } from "@/lib/services/stats.service";
import {
  acceptBody,
  acceptedItem,
  insertBackdatedOutcome,
  lessonBody,
  proposal,
  rejectedItem,
  signUpUser,
  type TestUser,
} from "./support";

const MODEL_A = "db-suite-model-a";

let user: TestUser;

beforeAll(async () => {
  user = await signUpUser("db-quality-rate");
});

describe("a user with no outcomes", () => {
  it("has no data and no rates", async () => {
    const stats = await getQualityStats(user.client);

    expect(stats.hasData).toBe(false);
    expect(stats.lesson.all.rate).toBeNull();
    expect(stats.lesson.recent.rate).toBeNull();
    expect(stats.manual.all.rate).toBeNull();
  });
});

describe("a fixed outcome set", () => {
  beforeAll(async () => {
    // Recent lesson set (model A): 3 unchanged, 1 corrected, 2 wrong, 1 known, 2 too easy.
    await acceptBody(
      user.client,
      lessonBody(
        "Quality lesson",
        [
          acceptedItem(proposal("break down")),
          acceptedItem(proposal("bring up")),
          acceptedItem(proposal("call off")),
          acceptedItem(proposal("come across"), { final: { translation: "natknąć się" } }),
          rejectedItem(proposal("figure out"), "reject_wrong"),
          rejectedItem(proposal("get over"), "reject_wrong"),
          rejectedItem(proposal("hold on"), "reject_known"),
          rejectedItem(proposal("keep up"), "reject_too_easy"),
          rejectedItem(proposal("let down"), "reject_too_easy"),
        ],
        MODEL_A,
      ),
    );
    // Recent manual save: 1 unchanged.
    await acceptBody(user.client, {
      source: "manual",
      tagName: null,
      model: MODEL_A,
      items: [acceptedItem(proposal("look after"))],
    });
    // Older lesson rows (31 days, outside the 30-day window): 2 wrong, model A.
    await insertBackdatedOutcome(user.client, { word: "make up", outcome: "rejected_wrong", model: MODEL_A }, 31);
    await insertBackdatedOutcome(user.client, { word: "pick up", outcome: "rejected_wrong", model: MODEL_A }, 31);
  });

  // recent: rate = (3 unchanged + 1 corrected) / (3 + 1 + 2 wrong) = 4 / 6; unchangedShare = 3 / (3 + 1) = 3 / 4
  const lessonRecent = { rate: 4 / 6, rated: 6, accepted: 4, unchangedShare: 3 / 4 };
  // all: rate = (3 unchanged + 1 corrected) / (3 + 1 + 2 recent wrong + 2 older wrong) = 4 / 8; unchangedShare = 3 / 4
  const lessonAll = { rate: 4 / 8, rated: 8, accepted: 4, unchangedShare: 3 / 4 };

  it("lesson recent figures use the last 30 days only", async () => {
    const stats = await getQualityStats(user.client);

    expect(stats.lesson.recent).toEqual(lessonRecent);
  });

  it("lesson all figures add the older rows", async () => {
    const stats = await getQualityStats(user.client);

    expect(stats.lesson.all).toEqual(lessonAll);
  });

  it("the manual save is counted apart from the lesson figures", async () => {
    const stats = await getQualityStats(user.client);

    // manual: rate = (1 unchanged + 0 corrected) / (1 + 0 + 0 wrong) = 1 / 1
    expect(stats.manual.all.rate).toBe(1 / 1);
    // The lesson figures above hold 4 accepted, not 5: the manual accept is not in them.
    expect(stats.lesson.all.accepted).toBe(4);
  });

  it("known and too-easy rejections are counted as word selection, not in the rate", async () => {
    const stats = await getQualityStats(user.client);

    expect(stats.wordSelection.all).toEqual({ known: 1, tooEasy: 2 });
  });

  it("the per-model figures for model A equal the lesson figures", async () => {
    const stats = await getQualityStats(user.client);

    expect(stats.lessonByModel).toEqual([{ model: MODEL_A, all: lessonAll, recent: lessonRecent }]);
  });

  it("has data", async () => {
    const stats = await getQualityStats(user.client);

    expect(stats.hasData).toBe(true);
  });
});
