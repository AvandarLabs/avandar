/** Data page blocks queue only when a data page id is known. */
import { describe, expect, it } from "vitest";
import { shouldQueueDataPageBlock } from "./shouldQueueDataPageBlock";

describe("shouldQueueDataPageBlock", () => {
  it("returns false without a dashboard id and true for a uuid", () => {
    expect(shouldQueueDataPageBlock(undefined)).toBe(false);
    expect(shouldQueueDataPageBlock("")).toBe(false);
    expect(
      shouldQueueDataPageBlock("a1b2c3d4-e5f6-7890-abcd-ef1234567890"),
    ).toBe(true);
  });
});
