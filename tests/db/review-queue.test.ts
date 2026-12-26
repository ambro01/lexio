// Integration test (test plan risk #3: review shows the wrong cards): the review queue and ratings against the
// database clock, through loadReviewQueue, rateCard and setMastered as the endpoints call them (FR-010, FR-011 and
// the S-06 decisions: due means `due <= now()`; general = non-mastered due cards by due, then new cards by
// created_at; tag = every card of the tag, mastered included; "Opanowane" removes a card from general review only
// and can be undone; a rating reschedules the card).
// Covers only what scripts/check-rls.mjs (S-06 steps) does not. Time is never frozen: history is placed relative to
// the DB clock with margins of at least one minute. Expected values are ids, flags and relative times from those
// rules, never values computed with production helpers (intervals are fuzzed).
import { beforeAll, describe, expect, it } from "vitest";
import { loadReviewQueue, rateCard, setMastered } from "@/lib/services/review.service";
import {
  acceptBody,
  acceptedItem,
  cardIdsByWord,
  lessonBody,
  logCount,
  proposal,
  queueIds,
  signUpUser,
  stateRow,
  tagIdByName,
  type DbClient,
  type TestUser,
  writeHandMadeState,
} from "./support";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** The largest limit review_queue accepts: every eligible card of this file's user fits in it. */
const ALL = 100;

let user: TestUser;

beforeAll(async () => {
  user = await signUpUser("review-queue");
});

/** Accepts one lesson set with these words under `tag` and returns the card ids, in the order of `words`. */
async function addCards(client: DbClient, tag: string, words: string[]): Promise<string[]> {
  await acceptBody(
    client,
    lessonBody(
      tag,
      words.map((word) => acceptedItem(proposal(word))),
    ),
  );
  const ids = await cardIdsByWord(client);
  return words.map((word) => {
    const id = ids.get(word);
    if (id === undefined) {
      throw new Error(`no card for ${word}`);
    }
    return id;
  });
}

function requireRow<T>(row: T | null): T {
  if (row === null) {
    throw new Error("expected a review_states row");
  }
  return row;
}

describe("due boundary", () => {
  let tagId: string;
  let justDueId: string;
  let almostDueId: string;

  beforeAll(async () => {
    const tag = "RQ boundary";
    [justDueId, almostDueId] = await addCards(user.client, tag, ["rq boundary past", "rq boundary future"]);
    await writeHandMadeState(user.client, justDueId, { dueOffsetMs: -MINUTE_MS });
    await writeHandMadeState(user.client, almostDueId, { dueOffsetMs: MINUTE_MS });
    tagId = await tagIdByName(user.client, tag);
  });

  it("a card due one minute ago is in the general queue, one due in a minute is not; the tag queue has both", async () => {
    const general = await queueIds(user.client, { limit: ALL });
    expect(general).toContain(justDueId);
    expect(general).not.toContain(almostDueId);

    const tagged = await queueIds(user.client, { tagId, limit: ALL });
    expect(tagged).toEqual(expect.arrayContaining([justDueId, almostDueId]));
    expect(tagged).toHaveLength(2);
  });
});

describe("due order", () => {
  let ids: { threeDays: string; twoDays: string; oneHour: string; fresh: string };

  beforeAll(async () => {
    const [threeDays, twoDays, oneHour, fresh] = await addCards(user.client, "RQ order", [
      "rq order three days",
      "rq order two days",
      "rq order one hour",
      "rq order new",
    ]);
    ids = { threeDays, twoDays, oneHour, fresh };
    // Written out of order, so the queue order cannot come from insertion order.
    await writeHandMadeState(user.client, oneHour, { dueOffsetMs: -HOUR_MS });
    await writeHandMadeState(user.client, threeDays, { dueOffsetMs: -3 * DAY_MS });
    await writeHandMadeState(user.client, twoDays, { dueOffsetMs: -2 * DAY_MS });
  });

  it("general queue: due cards oldest due first (-3 d, -2 d, -1 h), all ahead of a new card", async () => {
    const general = await queueIds(user.client, { limit: ALL });
    const positions = [ids.threeDays, ids.twoDays, ids.oneHour, ids.fresh].map((id) => general.indexOf(id));

    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe("general limit with a surplus of eligible cards", () => {
  // Own user: the limit is checked on the exact general queue, which other describes' cards would fill.
  let own: TestUser;
  let ids: { dueOld: string; dueRecent: string; firstNew: string; secondNew: string; thirdNew: string };

  beforeAll(async () => {
    own = await signUpUser("review-queue-limit");
    const tag = "RQ limit";
    // Separate sets give the new cards distinct created_at values, so their order is defined.
    const [dueRecent, dueOld, firstNew] = await addCards(own.client, tag, [
      "rq limit due recent",
      "rq limit due old",
      "rq limit new one",
    ]);
    const [secondNew] = await addCards(own.client, tag, ["rq limit new two"]);
    const [thirdNew] = await addCards(own.client, tag, ["rq limit new three"]);
    await writeHandMadeState(own.client, dueRecent, { dueOffsetMs: -DAY_MS });
    await writeHandMadeState(own.client, dueOld, { dueOffsetMs: -2 * DAY_MS });
    ids = { dueOld, dueRecent, firstNew, secondNew, thirdNew };
  });

  it("limit 3 of 5 eligible: the 2 due cards by due, then the oldest new card", async () => {
    expect(await queueIds(own.client, { limit: 3 })).toEqual([ids.dueOld, ids.dueRecent, ids.firstNew]);
  });

  it("limit 100: all 5 eligible cards, due first, then new by creation", async () => {
    expect(await queueIds(own.client, { limit: ALL })).toEqual([
      ids.dueOld,
      ids.dueRecent,
      ids.firstNew,
      ids.secondNew,
      ids.thirdNew,
    ]);
  });
});

describe("tag limit", () => {
  let tagId: string;
  let cardIds: string[];

  beforeAll(async () => {
    const tag = "RQ tag limit";
    cardIds = await addCards(user.client, tag, ["rq tag one", "rq tag two", "rq tag three", "rq tag four"]);
    tagId = await tagIdByName(user.client, tag);
  });

  // Pinned current behaviour, not a PRD rule: FR-010 names the limit for general mode only; the UI also applies the
  // session limit to a tag review.
  it("a tag with 4 cards and limit 2 returns exactly 2 of its cards", async () => {
    const tagged = await queueIds(user.client, { tagId, limit: 2 });

    expect(tagged).toHaveLength(2);
    expect(cardIds).toEqual(expect.arrayContaining(tagged));
  });
});

describe("unknown tag", () => {
  it("a tag id the user does not have returns an empty list", async () => {
    expect(await loadReviewQueue(user.client, { tagId: crypto.randomUUID(), limit: ALL })).toEqual([]);
  });
});

describe('"Opanowane" on a reviewed card', () => {
  let tagId: string;
  let overdueId: string;
  let futureId: string;

  beforeAll(async () => {
    const tag = "RQ mastered";
    [overdueId, futureId] = await addCards(user.client, tag, ["rq mastered overdue", "rq mastered future"]);
    await writeHandMadeState(user.client, overdueId, { dueOffsetMs: -DAY_MS, reps: 3 });
    await writeHandMadeState(user.client, futureId, { dueOffsetMs: 2 * DAY_MS, reps: 3 });
    tagId = await tagIdByName(user.client, tag);
  });

  it("marking leaves general review but not the tag; undoing brings it back; due and reps are kept", async () => {
    const before = requireRow(await stateRow(user.client, overdueId));
    expect(await queueIds(user.client, { limit: ALL })).toContain(overdueId);

    await setMastered(user.client, overdueId, true, new Date());
    expect(await queueIds(user.client, { limit: ALL })).not.toContain(overdueId);
    const tagged = await loadReviewQueue(user.client, { tagId, limit: ALL });
    expect(tagged.find((card) => card.id === overdueId)?.mastered).toBe(true);
    const whileMastered = requireRow(await stateRow(user.client, overdueId));
    expect(new Date(whileMastered.due).getTime()).toBe(new Date(before.due).getTime());
    expect(whileMastered.reps).toBe(before.reps);

    await setMastered(user.client, overdueId, false, new Date());
    expect(await queueIds(user.client, { limit: ALL })).toContain(overdueId);
    const after = requireRow(await stateRow(user.client, overdueId));
    expect(new Date(after.due).getTime()).toBe(new Date(before.due).getTime());
    expect(after.reps).toBe(before.reps);
  });

  it("undoing on a card whose due is still in the future keeps it out of general review", async () => {
    await setMastered(user.client, futureId, true, new Date());
    await setMastered(user.client, futureId, false, new Date());

    expect(await queueIds(user.client, { limit: ALL })).not.toContain(futureId);
    const tagged = await loadReviewQueue(user.client, { tagId, limit: ALL });
    expect(tagged.find((card) => card.id === futureId)?.mastered).toBe(false);
  });
});

describe("a real rating leaves the queue", () => {
  let tagId: string;
  let cardId: string;

  beforeAll(async () => {
    const tag = "RQ rated now";
    [cardId] = await addCards(user.client, tag, ["rq rated now"]);
    tagId = await tagIdByName(user.client, tag);
  });

  it('a new card rated "good" now is rescheduled: out of general, still in the tag, no longer new', async () => {
    expect(await queueIds(user.client, { limit: ALL })).toContain(cardId);

    const ratedAt = new Date();
    await rateCard(user.client, cardId, "good", ratedAt);

    expect(await queueIds(user.client, { limit: ALL })).not.toContain(cardId);
    const tagged = await loadReviewQueue(user.client, { tagId, limit: ALL });
    expect(tagged.find((card) => card.id === cardId)?.isNew).toBe(false);
    const row = requireRow(await stateRow(user.client, cardId));
    expect(new Date(row.due).getTime()).toBeGreaterThan(ratedAt.getTime());
    expect(await logCount(user.client, cardId)).toBe(1);
  });
});

describe("a real rating comes back when due", () => {
  let ratedId: string;
  let freshId: string;

  beforeAll(async () => {
    [ratedId, freshId] = await addCards(user.client, "RQ rated past", ["rq rated past", "rq rated past new"]);
  });

  it('a card rated "again" half an hour ago is due again; rated "good" now it leaves general review', async () => {
    // Rated in the past, so the scheduler's short "again" step has already passed on the DB clock. Half an hour
    // (not days) keeps the card's due within the last hour, so a stricter "is due" rule would hide it.
    await rateCard(user.client, ratedId, "again", new Date(Date.now() - 30 * MINUTE_MS));

    const general = await loadReviewQueue(user.client, { limit: ALL });
    const ids = general.map((card) => card.id);
    expect(ids).toContain(ratedId);
    expect(ids).toContain(freshId);
    expect(ids.indexOf(ratedId)).toBeLessThan(ids.indexOf(freshId));
    expect(general.find((card) => card.id === ratedId)?.isNew).toBe(false);
    const firstDue = new Date(requireRow(await stateRow(user.client, ratedId)).due).getTime();

    await rateCard(user.client, ratedId, "good", new Date());

    const secondDue = new Date(requireRow(await stateRow(user.client, ratedId)).due).getTime();
    expect(secondDue).toBeGreaterThan(firstDue);
    expect(await queueIds(user.client, { limit: ALL })).not.toContain(ratedId);
    expect(await logCount(user.client, ratedId)).toBe(2);
  });
});
