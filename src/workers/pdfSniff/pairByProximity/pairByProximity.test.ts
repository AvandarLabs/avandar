import { describe, expect, it } from "vitest";
import { pairByProximity } from "./pairByProximity";
import type { AssembledLabel, TextItem } from "../pdfSniff.types";

function label({
  text,
  cx,
  cy,
}: {
  text: string;
  cx: number;
  cy: number;
}): AssembledLabel {
  return {
    text,
    cx,
    cy,
    bbox: [cx - 20, cy - 4, cx + 20, cy + 4],
    items: [],
  };
}

function value({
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
    width: 12,
    height: 8,
    fontName: "f1",
    unmappedCharRatio: 0,
  };
}

describe("pairByProximity", () => {
  it("pairs each value with its nearest label", () => {
    const result = pairByProximity({
      values: [value({ text: "408", x: 490, y: 305 })],
      labels: [
        label({ text: "KHARTOUM", cx: 497, cy: 302 }),
        label({ text: "KASSALA", cx: 600, cy: 400 }),
      ],
    });

    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]!.label).toBe("KHARTOUM");
    expect(result.pairs[0]!.value).toBe("408");
  });

  it("reports an ambiguity ratio for every pair", () => {
    const result = pairByProximity({
      values: [value({ text: "83", x: 480, y: 285 })],
      labels: [
        label({ text: "RIVER NILE", cx: 483, cy: 283 }),
        label({ text: "RED SEA", cx: 510, cy: 254 }),
      ],
    });

    // Best over runner-up. Near 1 means the two candidates are equally close.
    expect(result.pairs[0]!.ambiguityRatio).toBeGreaterThan(0);
    expect(result.pairs[0]!.ambiguityRatio).toBeLessThanOrEqual(1);
  });

  it("flags a pair whose runner-up is nearly as close", () => {
    // Regression from the design measurement: on the OCHA map, 83 sat almost
    // equidistant between RIVER NILE and RED SEA at a ratio of 0.94. The pair
    // happened to be right, but shipping it unflagged would have been luck.
    // The value sits between the two labels, 28 points from the winner and
    // 29.8 from the runner-up, which reproduces that 0.94.
    const result = pairByProximity({
      values: [value({ text: "83", x: 484, y: 285 })],
      labels: [
        label({ text: "RIVER NILE", cx: 462, cy: 289 }),
        label({ text: "RED SEA", cx: 519, cy: 282 }),
      ],
    });

    expect(result.pairs[0]!.isAmbiguous).toBe(true);
  });

  it("does not flag a pair with a clear winner", () => {
    const result = pairByProximity({
      values: [value({ text: "29", x: 428, y: 262 })],
      labels: [
        label({ text: "NORTHERN", cx: 427, cy: 261 }),
        label({ text: "RED SEA", cx: 700, cy: 700 }),
      ],
    });

    expect(result.pairs[0]!.isAmbiguous).toBe(false);
  });

  it("reports labels that matched no value", () => {
    // A state with no figure printed on it is information, not noise: the
    // reviewer needs to know we saw the label and found nothing for it.
    const result = pairByProximity({
      values: [value({ text: "408", x: 490, y: 305 })],
      labels: [
        label({ text: "KHARTOUM", cx: 497, cy: 302 }),
        label({ text: "ABYEI", cx: 100, cy: 100 }),
      ],
    });

    expect(result.unmatchedLabels).toEqual(["ABYEI"]);
  });

  it("reports values that matched no label", () => {
    const result = pairByProximity({
      values: [value({ text: "408", x: 490, y: 305 })],
      labels: [],
    });

    expect(result.unmatchedValues).toEqual(["408"]);
    expect(result.pairs).toHaveLength(0);
  });

  it("never assigns one label to two values", () => {
    // Two figures next to one label means we have misread the graphic. Taking
    // the closer one and flagging the other is honest; silently overwriting
    // is not.
    const result = pairByProximity({
      values: [
        value({ text: "408", x: 490, y: 305 }),
        value({ text: "409", x: 492, y: 307 }),
      ],
      labels: [label({ text: "KHARTOUM", cx: 497, cy: 302 })],
    });

    expect(result.pairs).toHaveLength(1);
    expect(result.unmatchedValues).toEqual(["409"]);
  });

  it("respects a custom ambiguity threshold", () => {
    const strict = pairByProximity({
      values: [value({ text: "83", x: 480, y: 285 })],
      labels: [
        label({ text: "A", cx: 483, cy: 283 }),
        label({ text: "B", cx: 500, cy: 300 }),
      ],
      ambiguityThreshold: 0.1,
    });

    expect(strict.pairs[0]!.isAmbiguous).toBe(true);
  });

  it("returns nothing for empty input", () => {
    const result = pairByProximity({ values: [], labels: [] });

    expect(result.pairs).toHaveLength(0);
    expect(result.unmatchedLabels).toEqual([]);
  });
});
