import { describe, expect, it } from "vitest";
import { RefreshFailure } from "./RefreshFailure";

describe("RefreshFailure.makeEchoTextFromLine", () => {
  it("removes control characters from a line", () => {
    expect(RefreshFailure.makeEchoTextFromLine("a\u001b[31mb\u0000c")).toBe(
      "a[31mbc",
    );
  });

  it("keeps a line of 200 characters or fewer unchanged", () => {
    const line = "a".repeat(200);

    expect(RefreshFailure.makeEchoTextFromLine(line)).toBe(line);
  });

  it("cuts a longer line to 200 characters, ending in an ellipsis", () => {
    expect(RefreshFailure.makeEchoTextFromLine("b".repeat(500))).toBe(
      `${"b".repeat(197)}...`,
    );
  });
});
