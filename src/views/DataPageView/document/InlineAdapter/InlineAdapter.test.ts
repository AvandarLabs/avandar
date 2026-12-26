import { describe, expect, it } from "vitest";
import { InlineAdapter } from "./InlineAdapter";

describe("InlineAdapter", () => {
  it("coalesces equivalent marks in canonical order and separates hard breaks", () => {
    const marks = [{ type: "italic" }, { type: "bold" }];
    expect(
      InlineAdapter.fromNode({
        content: [
          { type: "text", text: "a", marks },
          { type: "text", text: "b", marks: [...marks].reverse() },
          { type: "hardBreak" },
          { type: "text", text: "c", marks },
        ],
      }),
    ).toEqual([
      {
        type: "text",
        text: "ab",
        marks: [{ type: "bold" }, { type: "italic" }],
      },
      { type: "hardBreak" },
      {
        type: "text",
        text: "c",
        marks: [{ type: "bold" }, { type: "italic" }],
      },
    ]);
  });

  it("preserves alternating runs and joins identical runs in large blocks", () => {
    const content = Array.from({ length: 10000 }, (_, index) => {
      return {
        type: "text",
        text: "x",
        ...(index % 2 ? { marks: [{ type: "bold" }] } : {}),
      };
    });
    expect(InlineAdapter.fromNode({ content })).toHaveLength(10000);
    expect(
      InlineAdapter.fromNode({
        content: content.map(() => {
          return { type: "text", text: "x" };
        }),
      }),
    ).toEqual([{ type: "text", text: "x".repeat(10000) }]);
  });
});
