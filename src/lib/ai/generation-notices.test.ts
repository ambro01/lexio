import { describe, expect, it } from "vitest";
import { generationNotices } from "./generation-notices";

const INVALID = "Pominięto 2 niepoprawnych propozycji AI";
const LOOKUP = "Nie udało się sprawdzić znanych słów — lista może zawierać słowa odrzucone wcześniej.";

describe("generationNotices", () => {
  it("returns no lines when nothing was skipped and the lookup worked", () => {
    expect(generationNotices({ remaining: 5, skippedKnown: 0, invalid: 0, knownLookup: "ok" })).toEqual([]);
  });

  it("treats missing fields as nothing to report", () => {
    expect(generationNotices({ remaining: 5 })).toEqual([]);
  });

  it("lists known words, malformed items and the failed lookup in this order", () => {
    expect(generationNotices({ remaining: 5, skippedKnown: 3, invalid: 2, knownLookup: "failed" })).toEqual([
      "Pominięto 3 znanych słów",
      INVALID,
      LOOKUP,
    ]);
  });

  it("warns when the lookup was unavailable", () => {
    expect(generationNotices({ remaining: 5, knownLookup: "unavailable" })).toEqual([LOOKUP]);
  });

  it("with no proposals left, explains why but does not warn about known words in the list", () => {
    expect(generationNotices({ remaining: 0, skippedKnown: 4, invalid: 2, knownLookup: "ok" })).toEqual([
      "AI nie znalazło nowych słów — pominięto 4 znanych.",
      INVALID,
    ]);
    expect(generationNotices({ remaining: 0, knownLookup: "failed" })).toEqual([]);
  });
});
