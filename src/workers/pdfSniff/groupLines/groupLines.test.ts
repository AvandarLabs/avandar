import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { groupLines } from "./groupLines";
import type { TextItem } from "../pdfSniff.types";

function textItem({
  text,
  x,
  y,
}: {
  text: string;
  x: number;
  y: number;
}): TextItem {
  return {
    text,
    x,
    y,
    width: text.length * 5,
    height: 10,
    fontName: "f1",
    unmappedCharRatio: 0,
  };
}

describe("groupLines", () => {
  it("groups items sharing a baseline into one line", () => {
    const lines = groupLines([
      textItem({ text: "District", x: 100, y: 600 }),
      textItem({ text: "Cases", x: 250, y: 600 }),
      textItem({ text: "Deaths", x: 400, y: 600 }),
    ]);

    expect(lines).toHaveLength(1);
    expect(lines[0]!.items.map(prop("text"))).toEqual([
      "District",
      "Cases",
      "Deaths",
    ]);
  });

  it("tolerates sub-point baseline jitter within a line", () => {
    // Baselines drift by a fraction of a point within a row. Treating that as
    // a new line would produce one line per cell.
    const lines = groupLines([
      textItem({ text: "Gao", x: 100, y: 580 }),
      textItem({ text: "1204", x: 250, y: 580.4 }),
      textItem({ text: "31", x: 400, y: 579.7 }),
    ]);

    expect(lines).toHaveLength(1);
  });

  it("returns lines top to bottom", () => {
    // PDF y grows upward, so the largest y is the topmost line.
    const lines = groupLines([
      textItem({ text: "bottom", x: 100, y: 100 }),
      textItem({ text: "top", x: 100, y: 700 }),
      textItem({ text: "middle", x: 100, y: 400 }),
    ]);

    expect(
      lines.map((l) => {
        return l.items[0]!.text;
      }),
    ).toEqual(["top", "middle", "bottom"]);
  });

  it("sorts items within a line left to right", () => {
    const lines = groupLines([
      textItem({ text: "third", x: 400, y: 600 }),
      textItem({ text: "first", x: 100, y: 600 }),
      textItem({ text: "second", x: 250, y: 600 }),
    ]);

    expect(lines[0]!.items.map(prop("text"))).toEqual([
      "first",
      "second",
      "third",
    ]);
  });

  it("reports each line's baseline and text", () => {
    const lines = groupLines([
      textItem({ text: "Responses:", x: 100, y: 600 }),
      textItem({ text: "Providing", x: 160, y: 600 }),
    ]);

    expect(lines[0]!.y).toBeCloseTo(600, 5);
    expect(lines[0]!.text).toBe("Responses: Providing");
  });

  it("returns an empty array for no items", () => {
    expect(groupLines([])).toEqual([]);
  });
});
