import { describe, expect, it } from "vitest";
import { assembleLabels } from "./assembleLabels";
import type { TextItem } from "../pdfSniff.types";
import { prop } from "@avandar/utils";

function label({
  text,
  x,
  y,
  width,
}: {
  text: string;
  x: number;
  y: number;
  width?: number;
}): TextItem {
  return {
    text,
    x,
    y,
    width: width ?? text.length * 5,
    height: 8,
    fontName: "f1",
    unmappedCharRatio: 0,
  };
}

describe("assembleLabels", () => {
  it("merges two words on the same line into one label", () => {
    // Regression: an earlier implementation compared centre distances, which
    // never merges long words, and split RED SEA into RED and SEA.
    const merged = assembleLabels([
      label({ text: "RED", x: 100, y: 500, width: 20 }),
      label({ text: "SEA", x: 123, y: 500, width: 20 }),
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]!.text).toBe("RED SEA");
  });

  it("merges a name wrapped onto a second line", () => {
    const merged = assembleLabels([
      label({ text: "NORTH", x: 100, y: 500, width: 30 }),
      label({ text: "DARFUR", x: 98, y: 492, width: 34 }),
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]!.text).toBe("NORTH DARFUR");
  });

  it("does not fuse two neighbouring labels on a dense map", () => {
    // Regression: KHARTOUM and KASSALA sit close together on the OCHA map.
    // An earlier implementation merged them into one label, which then
    // attracted both of their values.
    const merged = assembleLabels([
      label({ text: "KHARTOUM", x: 480, y: 500, width: 45 }),
      label({ text: "KASSALA", x: 540, y: 495, width: 40 }),
    ]);

    expect(merged).toHaveLength(2);
    expect(
      merged
        .map(prop("text"))
        .sort(),
    ).toEqual(["KASSALA", "KHARTOUM"]);
  });

  it("does not stack two labels that are merely near each other", () => {
    // Same y-gap as a wrapped name, but the x centres are far apart.
    const merged = assembleLabels([
      label({ text: "SENNAR", x: 100, y: 500, width: 35 }),
      label({ text: "GEDAREF", x: 200, y: 492, width: 40 }),
    ]);

    expect(merged).toHaveLength(2);
  });

  it("reports the merged centroid, not the first item's position", () => {
    const [merged] = assembleLabels([
      label({ text: "RED", x: 100, y: 500, width: 20 }),
      label({ text: "SEA", x: 123, y: 500, width: 20 }),
    ]);

    // Centre of the union box: x from 100 to 143.
    expect(merged!.cx).toBeCloseTo(121.5, 1);
    expect(merged!.cy).toBeCloseTo(504, 1);
  });

  it("merges three fragments into one label", () => {
    const merged = assembleLabels([
      label({ text: "WEST", x: 100, y: 500, width: 25 }),
      label({ text: "NORTH", x: 128, y: 500, width: 30 }),
      label({ text: "KORDOFAN", x: 100, y: 492, width: 50 }),
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]!.text).toBe("WEST NORTH KORDOFAN");
  });

  it("returns an empty array for no items", () => {
    expect(assembleLabels([])).toEqual([]);
  });
});
