// Integration test (test plan risk #4: ownership by id): user B passes the id of user A's card or tag to every
// id-based service operation the endpoints call. Oracle, from the PRD ("A user never sees another user's flashcards,
// tags or statistics"; each user sees and edits only their own data): B's outcome for A's id equals B's outcome for a
// random uuid that no one owns (B cannot even tell the card exists), and neither A's nor B's rows change. A's own
// call on the same id then succeeds, so the denial is about ownership, not a broken fixture.
// Catches a dropped visibility check, a `security definer` rewrite, a policy loosened to `true`, or a route-side
// switch to an admin client that the service would carry (context/archive/2026-12-26-testing-ownership-by-id/research.md).
// Expected outcomes are literals from the plan table, never values computed with production helpers.
import { beforeAll, describe, expect, it } from "vitest";
import {
  addFlashcardTag,
  deleteFlashcard,
  removeFlashcardTag,
  updateFlashcard,
} from "@/lib/services/flashcards.service";
import { loadReviewQueue, rateCard, setMastered } from "@/lib/services/review.service";
import {
  acceptBody,
  acceptedItem,
  cardIdsByWord,
  lessonBody,
  proposal,
  signUpUser,
  tagIdByName,
  type DbClient,
  type TestUser,
} from "./support";

/** The largest limit review_queue accepts. */
const ALL = 100;

const A_TAG = "Ownership A";
const B_TAG = "Ownership B";

/** A's fixture cards: one per operation that changes its card, so rows stay independent of test order. */
const WORDS = {
  tagged: "own look up",
  delete: "own give up",
  tagAdd: "own carry on",
  tagRemove: "own put off",
  neverReviewedRate: "own run out",
  neverReviewedMaster: "own turn down",
  reviewed: "own figure out",
  mastered: "own break down",
} as const;

type FixtureKey = keyof typeof WORDS;

type Outcome = { ok: true; value: unknown } | { ok: false; errorClass: string };

/** Runs a service call and normalises its result, so B's outcome for A's id and for a random id can be compared. */
async function outcomeOf(call: () => Promise<unknown>): Promise<Outcome> {
  try {
    return { ok: true, value: await call() };
  } catch (error) {
    return { ok: false, errorClass: error instanceof Error ? error.constructor.name : typeof error };
  }
}

const NOT_FOUND: Outcome = { ok: false, errorClass: "FlashcardNotFoundError" };

interface Snapshot {
  flashcards: unknown[];
  tags: unknown[];
  flashcardTags: unknown[];
  reviewStates: unknown[];
  reviewLogCount: number;
}

function rowsOf<T>(table: string, result: { data: T[] | null; error: { code: string; message: string } | null }): T[] {
  if (result.error) {
    throw new Error(`${table} snapshot failed: ${result.error.code} ${result.error.message}`);
  }
  return result.data ?? [];
}

/** Every row the user can see in the card tables, in a deterministic order, plus the number of review_log rows. */
async function snapshot(client: DbClient): Promise<Snapshot> {
  const [flashcards, tags, flashcardTags, reviewStates, reviewLog] = await Promise.all([
    client.from("flashcards").select("*").order("id"),
    client.from("tags").select("*").order("id"),
    client.from("flashcard_tags").select("*").order("flashcard_id").order("tag_id"),
    client.from("review_states").select("*").order("flashcard_id"),
    client.from("review_log").select("*", { count: "exact", head: true }),
  ]);
  if (reviewLog.error) {
    throw new Error(`review_log snapshot failed: ${reviewLog.error.code} ${reviewLog.error.message}`);
  }
  if (reviewLog.count === null) {
    throw new Error("review_log snapshot returned no count");
  }
  return {
    flashcards: rowsOf("flashcards", flashcards),
    tags: rowsOf("tags", tags),
    flashcardTags: rowsOf("flashcard_tags", flashcardTags),
    reviewStates: rowsOf("review_states", reviewStates),
    reviewLogCount: reviewLog.count,
  };
}

/** Whether the user can see a link between this card and this tag. */
async function hasLink(client: DbClient, flashcardId: string, tagId: string): Promise<boolean> {
  const { data, error } = await client
    .from("flashcard_tags")
    .select("flashcard_id")
    .eq("flashcard_id", flashcardId)
    .eq("tag_id", tagId);
  if (error) {
    throw new Error(`link read failed: ${error.code} ${error.message}`);
  }
  return data.length > 0;
}

let a: TestUser;
let b: TestUser;
let ids: Record<FixtureKey, string>;
let aTagId: string;

beforeAll(async () => {
  a = await signUpUser("ownership-a");
  b = await signUpUser("ownership-b");

  await acceptBody(
    a.client,
    lessonBody(
      A_TAG,
      Object.values(WORDS).map((word) => acceptedItem(proposal(word))),
    ),
  );
  const byWord = await cardIdsByWord(a.client);
  const entries = Object.entries(WORDS).map(([key, word]) => {
    const id = byWord.get(word);
    if (id === undefined) {
      throw new Error(`no card for ${word}`);
    }
    return [key, id] as const;
  });
  ids = Object.fromEntries(entries) as Record<FixtureKey, string>;
  aTagId = await tagIdByName(a.client, A_TAG);

  // A reviewed card (has a state row) and a mastered one, both through the real scheduler.
  await rateCard(a.client, ids.reviewed, "good", new Date());
  await rateCard(a.client, ids.mastered, "good", new Date());
  await setMastered(a.client, ids.mastered, true, new Date());

  // B has data of its own, so B's snapshot would show a row written into B's account.
  await acceptBody(b.client, lessonBody(B_TAG, [acceptedItem(proposal("own set up"))]));
});

interface ParityRow {
  name: string;
  fixture: FixtureKey;
  /** The operation, run as `client` on card `id`. */
  call: (client: DbClient, id: string) => Promise<unknown>;
  /** B's outcome, the same for A's id and for a random id (plan table, "Expected for B"). */
  expected: Outcome;
  /** A's own call on the fixture; runs after B's calls and the snapshot checks. */
  control: (id: string) => Promise<void>;
}

const PARITY_ROWS: ParityRow[] = [
  {
    name: "read: updateFlashcard with no changes",
    fixture: "tagged",
    call: (client, id) => updateFlashcard(client, id, {}),
    expected: NOT_FOUND,
    control: async (id) => {
      const card = await updateFlashcard(a.client, id, {});
      expect(card.id).toBe(id);
      expect(card.tags.map((tag) => tag.id)).toContain(aTagId);
    },
  },
  {
    name: "edit: updateFlashcard with full content",
    fixture: "tagged",
    call: (client, id) =>
      updateFlashcard(client, id, {
        word: "own taken over",
        translation: "przejęte",
        additionalMeanings: ["cudze"],
        exampleSentence: "Someone else's card was taken over.",
        cefr: "C2",
      }),
    expected: NOT_FOUND,
    control: async (id) => {
      const card = await updateFlashcard(a.client, id, {
        word: "own look up",
        translation: "sprawdzić",
        additionalMeanings: ["wyszukać"],
        exampleSentence: "Look up the word in a dictionary.",
        cefr: "B2",
      });
      expect(card).toMatchObject({
        id,
        word: "own look up",
        translation: "sprawdzić",
        additionalMeanings: ["wyszukać"],
        exampleSentence: "Look up the word in a dictionary.",
        cefr: "B2",
      });
    },
  },
  {
    name: "delete: deleteFlashcard",
    fixture: "delete",
    call: (client, id) => deleteFlashcard(client, id),
    expected: NOT_FOUND,
    control: async (id) => {
      expect(await outcomeOf(() => deleteFlashcard(a.client, id))).toEqual({ ok: true, value: undefined });
    },
  },
  {
    name: "tag add: addFlashcardTag with a new tag name",
    fixture: "tagAdd",
    call: (client, id) => addFlashcardTag(client, id, "Ownership B attack"),
    expected: NOT_FOUND,
    control: async (id) => {
      const result = await addFlashcardTag(a.client, id, "Ownership A extra");
      expect(result.linked).toBe(true);
    },
  },
  {
    // Removing a link is a silent no-op for a link the caller cannot see (the route answers 204 either way).
    name: "tag remove: removeFlashcardTag with A's tag id",
    fixture: "tagRemove",
    call: (client, id) => removeFlashcardTag(client, id, aTagId),
    expected: { ok: true, value: undefined },
    control: async (id) => {
      await removeFlashcardTag(a.client, id, aTagId);
      expect(await hasLink(a.client, id, aTagId)).toBe(false);
    },
  },
  {
    name: "rate a card with no state row: rateCard",
    fixture: "neverReviewedRate",
    call: (client, id) => rateCard(client, id, "good", new Date()),
    expected: NOT_FOUND,
    control: async (id) => {
      await rateCard(a.client, id, "good", new Date());
    },
  },
  {
    name: "rate a card with a state row: rateCard",
    fixture: "reviewed",
    call: (client, id) => rateCard(client, id, "good", new Date()),
    expected: NOT_FOUND,
    control: async (id) => {
      await rateCard(a.client, id, "good", new Date());
    },
  },
  {
    name: '"Opanowane" on a card with no state row: setMastered(true)',
    fixture: "neverReviewedMaster",
    call: (client, id) => setMastered(client, id, true, new Date()),
    expected: NOT_FOUND,
    control: async (id) => {
      await setMastered(a.client, id, true, new Date());
    },
  },
  {
    name: 'undo "Opanowane" on a mastered card: setMastered(false)',
    fixture: "mastered",
    call: (client, id) => setMastered(client, id, false, new Date()),
    expected: NOT_FOUND,
    control: async (id) => {
      await setMastered(a.client, id, false, new Date());
    },
  },
];

describe("B on A's card id, through the service layer", () => {
  it.each(PARITY_ROWS)("$name: same outcome as a random id, nothing changes, A's own call works", async (row) => {
    const id = ids[row.fixture];
    const aBefore = await snapshot(a.client);
    const bBefore = await snapshot(b.client);

    const onAsId = await outcomeOf(() => row.call(b.client, id));
    const onRandomId = await outcomeOf(() => row.call(b.client, crypto.randomUUID()));

    const aAfter = await snapshot(a.client);
    const bAfter = await snapshot(b.client);

    expect(onAsId).toEqual(onRandomId);
    expect(onAsId).toEqual(row.expected);
    expect(aAfter).toEqual(aBefore);
    expect(bAfter).toEqual(bBefore);
    if (row.fixture === "tagRemove") {
      expect(aAfter.flashcardTags).toContainEqual(expect.objectContaining({ flashcard_id: id, tag_id: aTagId }));
    }

    await row.control(id);
  });
});

describe("B on A's tag id", () => {
  it("the review queue for A's tag is empty, the same as for a random tag id", async () => {
    const forAsTag = await loadReviewQueue(b.client, { tagId: aTagId, limit: ALL });
    const forRandomTag = await loadReviewQueue(b.client, { tagId: crypto.randomUUID(), limit: ALL });

    expect(forAsTag).toEqual(forRandomTag);
    expect(forAsTag).toEqual([]);
  });

  it("renaming or deleting A's tag by id touches 0 rows, the same as a random id; A's tag and links stay", async () => {
    const aBefore = await snapshot(a.client);
    const bBefore = await snapshot(b.client);
    const randomId = crypto.randomUUID();

    const renameAs = await b.client.from("tags").update({ name: "Ownership renamed" }).eq("id", aTagId).select();
    const renameRandom = await b.client.from("tags").update({ name: "Ownership renamed" }).eq("id", randomId).select();
    const deleteAs = await b.client.from("tags").delete().eq("id", aTagId).select();
    const deleteRandom = await b.client.from("tags").delete().eq("id", randomId).select();

    const aAfter = await snapshot(a.client);
    const bAfter = await snapshot(b.client);

    expect({ data: renameAs.data, error: renameAs.error }).toEqual({
      data: renameRandom.data,
      error: renameRandom.error,
    });
    expect({ data: renameAs.data, error: renameAs.error }).toEqual({ data: [], error: null });
    expect({ data: deleteAs.data, error: deleteAs.error }).toEqual({
      data: deleteRandom.data,
      error: deleteRandom.error,
    });
    expect({ data: deleteAs.data, error: deleteAs.error }).toEqual({ data: [], error: null });
    expect(aAfter).toEqual(aBefore);
    expect(bAfter).toEqual(bBefore);
  });
});
