import { afterEach, describe, expect, it, vi } from "vitest";
import { authErrorMessage } from "./auth-errors";

describe("authErrorMessage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("translates a known code without logging", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(authErrorMessage({ code: "invalid_credentials", status: 400 })).toBe("Nieprawidłowy email lub hasło.");
    expect(log).not.toHaveBeenCalled();
  });

  it.each([{ code: "something_new", status: 500 }, { status: 0 }])(
    "falls back to a general message and logs the cause: %o",
    (error) => {
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      expect(authErrorMessage(error)).toBe("Coś poszło nie tak. Spróbuj ponownie.");
      expect(log).toHaveBeenCalledOnce();
    },
  );
});
