// Contract test (test plan risks #2 and #3): the raw shapes of accept_proposal_set, proposal_outcome_stats and
// review_queue, as documented in docs/reference/contract-surfaces.md, on a DB built from zero by the migrations. The generated types are not
// trusted here (they mark `model` non-null and `n` a number), so raw rows are read as plain records.
// Expected values are literals from contract-surfaces, never production constants or helpers.
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptBody,
  acceptedItem,
  cardIdsByWord,
  insertBackdatedOutcome,
  lessonBody,
  ownOutcomeCount,
  proposal,
  rejectedItem,
  signUpUser,
  TEST_MODEL,
  type TestUser,
  writeHandMadeState,
} from "./support";

// contract-surfaces: `proposal_outcomes.source` and `proposal_outcomes.outcome` values.
const DOCUMENTED_SOURCES = ["lesson", "manual"];
const DOCUMENTED_OUTCOMES = [
  "accepted_unchanged",
  "accepted_corrected",
  "rejected_wrong",
  "rejected_known",
  "rejected_too_easy",
];

type RawRow = Record<string, unknown>;

/** An `accept_proposal_set` item exactly as the function documents it (already classified). */
function rawItem(word: string, outcome: string) {
  return {
    word,
    translation: `tłumaczenie ${word}`,
    additionalMeanings: [],
    exampleSentence: "",
    cefr: "B1",
    outcome,
  };
}

let user: TestUser;

beforeAll(async () => {
  user = await signUpUser("db-rpc-contract");
});

describe("accept_proposal_set", () => {
  it("returns { created, merged, rejected } numbers through acceptProposalSet", async () => {
    const result = await acceptBody(
      user.client,
      lessonBody("Contract service", [
        acceptedItem(proposal("contract give up")),
        rejectedItem(proposal("contract run out"), "reject_wrong"),
      ]),
    );

    expect(result).toEqual({ created: 1, merged: 0, rejected: 1 });
  });

  it("raw call returns exactly one row with exactly created_count, merged_count, rejected_count (numbers)", async () => {
    const { data, error } = await user.client
      .rpc("accept_proposal_set", {
        p_tag_name: "Contract raw",
        p_model: TEST_MODEL,
        p_items: [rawItem("contract raw one", "accepted_unchanged"), rawItem("contract raw two", "rejected_known")],
        p_source: "lesson",
      })
      .overrideTypes<RawRow[], { merge: false }>();

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    const row = data?.[0] ?? {};
    expect(Object.keys(row).sort()).toEqual(["created_count", "merged_count", "rejected_count"]);
    expect(row).toEqual({ created_count: 1, merged_count: 0, rejected_count: 1 });
  });

  it("a three-argument call (no p_source) is stored with source = 'lesson'", async () => {
    const tagName = "Contract default source";
    const { error } = await user.client.rpc("accept_proposal_set", {
      p_tag_name: tagName,
      p_model: TEST_MODEL,
      p_items: [
        rawItem("contract default one", "accepted_unchanged"),
        rawItem("contract default two", "rejected_wrong"),
      ],
    });
    expect(error).toBeNull();

    const outcomes = await user.client.from("proposal_outcomes").select("source").eq("tag_name", tagName);
    expect(outcomes.error).toBeNull();
    expect(outcomes.data).toEqual([{ source: "lesson" }, { source: "lesson" }]);
  });
});

describe("proposal_outcome_stats", () => {
  const nullModelWord = "contract null model";

  beforeAll(async () => {
    // Own rows of every kind the stats can group: a lesson set with a model, plus one row without a model,
    // backdated past the 30-day window (the test-only direct insert).
    await acceptBody(
      user.client,
      lessonBody("Contract stats", [
        acceptedItem(proposal("contract stats unchanged")),
        acceptedItem(proposal("contract stats corrected"), { final: { translation: "poprawione" } }),
        rejectedItem(proposal("contract stats known"), "reject_known"),
        rejectedItem(proposal("contract stats easy"), "reject_too_easy"),
      ]),
    );
    await insertBackdatedOutcome(user.client, { word: nullModelWord, outcome: "rejected_wrong", model: null }, 31);
  });

  async function rawStats(): Promise<RawRow[]> {
    const { data, error } = await user.client.rpc("proposal_outcome_stats").overrideTypes<RawRow[], { merge: false }>();
    expect(error).toBeNull();
    return data ?? [];
  }

  it("rows have exactly source, model, outcome, recent, n with documented values", async () => {
    const rows = await rawStats();

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const context = JSON.stringify(row);
      expect(Object.keys(row).sort(), context).toEqual(["model", "n", "outcome", "recent", "source"]);
      expect(DOCUMENTED_SOURCES, context).toContain(row.source);
      expect(DOCUMENTED_OUTCOMES, context).toContain(row.outcome);
      expect(row.model === null || typeof row.model === "string", `model is string or null: ${context}`).toBe(true);
      expect(typeof row.recent, context).toBe("boolean");
      expect(Number.isInteger(Number(row.n)), `n is a finite integer: ${context}`).toBe(true);
    }
  });

  it("the sum of n equals the user's own proposal_outcomes row count (no row dropped)", async () => {
    const rows = await rawStats();
    const own = await ownOutcomeCount(user.client);

    const total = rows.reduce((sum, row) => sum + Number(row.n), 0);
    expect(own).toBeGreaterThan(0);
    expect(total).toBe(own);
  });

  it("a row recorded without a model comes back as its own group with model === null", async () => {
    const rows = await rawStats();

    const nullModel = rows.filter((row) => row.model === null);
    expect(nullModel).toHaveLength(1);
    expect(nullModel[0]).toMatchObject({ source: "lesson", outcome: "rejected_wrong", recent: false });
    expect(Number(nullModel[0]?.n)).toBe(1);
  });
});

describe("review_queue", () => {
  // contract-surfaces: the `review_queue` row — the card content columns plus due, state and mastered.
  const DOCUMENTED_QUEUE_KEYS = [
    "additional_meanings",
    "cefr",
    "due",
    "example_sentence",
    "id",
    "mastered",
    "state",
    "translation",
    "word",
  ];
  const newWord = "contract queue new";
  const reviewedWord = "contract queue reviewed";
  // Own user: the file user's cards from the other blocks are new, so they would be in the general queue too.
  let queueUser: TestUser;
  let newId: string;
  let reviewedId: string;

  beforeAll(async () => {
    queueUser = await signUpUser("db-rpc-contract-queue");
    await acceptBody(
      queueUser.client,
      lessonBody("Contract queue", [acceptedItem(proposal(newWord)), acceptedItem(proposal(reviewedWord))]),
    );
    const ids = await cardIdsByWord(queueUser.client);
    newId = ids.get(newWord) ?? "";
    reviewedId = ids.get(reviewedWord) ?? "";
    // Due an hour ago, so the reviewed card is in the general queue next to the never-reviewed one.
    await writeHandMadeState(queueUser.client, reviewedId, { dueOffsetMs: -60 * 60 * 1000 });
  });

  async function rawQueue(): Promise<RawRow[]> {
    const { data, error } = await queueUser.client
      .rpc("review_queue", { p_limit: 10 })
      .overrideTypes<RawRow[], { merge: false }>();
    expect(error).toBeNull();
    return data ?? [];
  }

  it("every row has exactly the documented columns", async () => {
    const rows = await rawQueue();

    expect(rows.map((row) => row.id).sort(), JSON.stringify(rows)).toEqual([newId, reviewedId].sort());
    for (const row of rows) {
      expect(Object.keys(row).sort(), JSON.stringify(row)).toEqual(DOCUMENTED_QUEUE_KEYS);
    }
  });

  it("a never-reviewed card comes back with due === null, state === null and mastered === false", async () => {
    const rows = await rawQueue();

    const row = rows.find((candidate) => candidate.id === newId);
    expect(row, `never-reviewed card in the queue: ${JSON.stringify(rows)}`).toBeDefined();
    expect(row?.due, JSON.stringify(row)).toBeNull();
    expect(row?.state, JSON.stringify(row)).toBeNull();
    expect(row?.mastered, JSON.stringify(row)).toBe(false);
  });

  it("a reviewed card comes back with a timestamp string due, a number state and a boolean mastered", async () => {
    const rows = await rawQueue();

    const row = rows.find((candidate) => candidate.id === reviewedId);
    expect(row, `reviewed card in the queue: ${JSON.stringify(rows)}`).toBeDefined();
    const context = JSON.stringify(row);
    expect(typeof row?.due, context).toBe("string");
    expect(Number.isNaN(Date.parse(String(row?.due))), `due is a parsable timestamp: ${context}`).toBe(false);
    expect(typeof row?.state, context).toBe("number");
    expect(typeof row?.mastered, context).toBe("boolean");
  });
});
