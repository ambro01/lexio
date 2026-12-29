import { describe, expect, it } from "vitest";
import { queueSummary, wordForm } from "./dashboard";

describe("queueSummary", () => {
  it("marks an empty queue", () => {
    expect(queueSummary(0)).toEqual({ count: 0, label: "0", empty: true });
  });

  it("shows the length below the cap", () => {
    expect(queueSummary(20)).toEqual({ count: 20, label: "20", empty: false });
    expect(queueSummary(99)).toEqual({ count: 99, label: "99", empty: false });
  });

  it("shows the cap with a plus once the read limit is reached", () => {
    expect(queueSummary(100)).toEqual({ count: 100, label: "100+", empty: false });
    expect(queueSummary(5, 5).label).toBe("5+");
  });
});

describe("wordForm", () => {
  it.each([
    [1, "słowo"],
    [3, "słowa"],
    [5, "słów"],
    [12, "słów"],
    [21, "słów"],
    [22, "słowa"],
    [100, "słów"],
  ])("%i -> %s", (count, expected) => {
    expect(wordForm(count)).toBe(expected);
  });
});
