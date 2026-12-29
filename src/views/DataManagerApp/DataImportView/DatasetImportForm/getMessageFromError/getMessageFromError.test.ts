import { describe, expect, it } from "vitest";
import { getMessageFromError } from "./getMessageFromError";

describe("getMessageFromError", () => {
  it("returns the trimmed message from an Error instance", () => {
    expect(getMessageFromError(new Error("  permission denied  "))).toBe(
      "permission denied",
    );
  });

  it("returns undefined for an Error with a blank message", () => {
    expect(getMessageFromError(new Error("   "))).toBeUndefined();
  });

  it("returns the trimmed message from a plain error-like object", () => {
    expect(
      getMessageFromError({
        code: "42501",
        message: "new row violates row-level security policy",
      }),
    ).toBe("new row violates row-level security policy");
  });

  it("returns undefined for non-object and nullish values", () => {
    expect(getMessageFromError(undefined)).toBeUndefined();
    expect(getMessageFromError(null)).toBeUndefined();
    expect(getMessageFromError("raw string")).toBeUndefined();
    expect(getMessageFromError({ message: 42 })).toBeUndefined();
  });
});
