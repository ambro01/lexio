import { describe, expect, it } from "vitest";
import { canRetry, nextTabIndex } from "./utils";

describe("canRetry", () => {
  it.each([null, 500, 502, 504])("allows a retry for %s", (status) => {
    expect(canRetry(status)).toBe(true);
  });

  it.each([400, 401, 409, 415, 503])("does not allow a retry for %s", (status) => {
    expect(canRetry(status)).toBe(false);
  });
});

describe("nextTabIndex", () => {
  it("moves right to the next tab", () => {
    expect(nextTabIndex("ArrowRight", 0, 3)).toBe(1);
  });

  it("wraps right from the last tab to the first", () => {
    expect(nextTabIndex("ArrowRight", 2, 3)).toBe(0);
  });

  it("moves left to the previous tab", () => {
    expect(nextTabIndex("ArrowLeft", 2, 3)).toBe(1);
  });

  it("wraps left from the first tab to the last", () => {
    expect(nextTabIndex("ArrowLeft", 0, 3)).toBe(2);
  });

  it("goes to the first tab on Home", () => {
    expect(nextTabIndex("Home", 2, 3)).toBe(0);
  });

  it("goes to the last tab on End", () => {
    expect(nextTabIndex("End", 0, 3)).toBe(2);
  });

  it("ignores an unrelated key", () => {
    expect(nextTabIndex("Enter", 1, 3)).toBeNull();
  });

  it.each(["ArrowRight", "ArrowLeft", "Home", "End"])("returns null for %s when there are no tabs", (key) => {
    expect(nextTabIndex(key, 0, 0)).toBeNull();
  });
});
