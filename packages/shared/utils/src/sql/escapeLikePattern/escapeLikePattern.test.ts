import { escapeLikePattern } from "@utils/sql/escapeLikePattern/escapeLikePattern.ts";
import { describe, expect, it } from "vitest";

describe("escapeLikePattern", () => {
  it.each([
    ["100%", "100\\%"],
    ["a_b", "a\\_b"],
    ["a\\b", "a\\\\b"],
    ["\\%_", "\\\\\\%\\_"],
    ["O'Brien", "O'Brien"],
  ])("escapes %j for a LIKE pattern", (search, escaped) => {
    expect(escapeLikePattern(search)).toBe(escaped);
  });
});
