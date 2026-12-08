import { describe, expect, it } from "vitest";
import { canRetry } from "./utils";

describe("canRetry", () => {
  it.each([null, 500, 502, 504])("allows a retry for %s", (status) => {
    expect(canRetry(status)).toBe(true);
  });

  it.each([400, 401, 409, 415, 503])("does not allow a retry for %s", (status) => {
    expect(canRetry(status)).toBe(false);
  });
});
