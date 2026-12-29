import { describe, expect, it } from "vitest";
import { extractLabelledGraphic } from "./extractLabelledGraphic";
import type {
  RegionGeometry,
  RuleSegment,
  TextItem,
} from "../../pdfSniff.types";

function item({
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

function region({
  textItems,
  rules = [],
  bbox = [0, 0, 600, 600],
}: {
  textItems: readonly TextItem[];
  rules?: readonly RuleSegment[];
  bbox?: RegionGeometry["bbox"];
}): RegionGeometry {
  return { pageIndex: 0, bbox, textItems, rules, marks: [] };
}

/** Axes matching the OCHA weekly trend chart's inner plot. */
const TREND_RULES: readonly RuleSegment[] = [
  { orientation: "horizontal", position: 187.8, span: [36, 559.3] },
  { orientation: "horizontal", position: 93.5, span: [72, 547.9] },
  { orientation: "horizontal", position: 61.1, span: [36, 559.3] },
  { orientation: "vertical", position: 36, span: [61.1, 187.8] },
  { orientation: "vertical", position: 559.3, span: [61.1, 187.8] },
];

const TREND_BBOX: RegionGeometry["bbox"] = [30, 55, 570, 215];

describe("extractLabelledGraphic", () => {
  it("produces a two-column label-and-value table", () => {
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "KHARTOUM", x: 480, y: 302, width: 45 }),
          item({ text: "408", x: 490, y: 292, width: 15 }),
          item({ text: "KASSALA", x: 560, y: 402, width: 40 }),
          item({ text: "200", x: 566, y: 392, width: 15 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(result.cells[0]).toEqual(["label", "value"]);
    expect(result.headerRows).toBe(1);
    expect(result.cells.slice(1)).toEqual([
      ["KHARTOUM", "408"],
      ["KASSALA", "200"],
    ]);
  });

  it("normalises values through normalizeCellValue", () => {
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "WASH", x: 100, y: 300, width: 25 }),
          item({ text: "$3,000", x: 100, y: 290, width: 30 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(result.cells[1]).toEqual(["WASH", "3000"]);
  });

  it("flags an ambiguous pair with its position", () => {
    // 83 sits between RIVER NILE and RED SEA, 36.5 points from the winner
    // and 38.5 from the runner-up, reproducing the near-tie measured during
    // design. The two labels have to stand well apart or assembleLabels
    // rightly reads them as one wrapped name and there is no runner-up left
    // to be ambiguous with. 12 belongs unambiguously to RED SEA and is here
    // so that no label is left over: an unmatched label carries a flag of
    // its own, which would drown out the one under test.
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "RIVER NILE", x: 440, y: 289, width: 45 }),
          item({ text: "RED SEA", x: 520, y: 289, width: 35 }),
          item({ text: "83", x: 493, y: 289, width: 12 }),
          item({ text: "12", x: 595, y: 289, width: 10 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(result.flags).toHaveLength(1);
    expect(result.flags[0]!.reason).toBe("ambiguous_association");
    expect(result.flags[0]!.rowIndex).toBe(0);
  });

  it("keeps an unmatched label as a row with an empty value", () => {
    // Dropping it would quietly shrink the dataset. A reviewer needs to see
    // that we found the label and no figure for it.
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "KHARTOUM", x: 480, y: 302, width: 45 }),
          item({ text: "408", x: 490, y: 292, width: 15 }),
          item({ text: "ABYEI", x: 100, y: 100, width: 25 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(result.cells).toContainEqual(["ABYEI", ""]);
    expect(
      result.flags.some((f) => {
        return f.reason === "unmatched_label";
      }),
    ).toBe(true);
  });

  it("treats a legend's bin boundaries as values, not labels", () => {
    // Documented failure from design: a region that includes the choropleth
    // legend reads 10, 500, 1,000 as state data. A user-drawn box excludes
    // the legend, but when it does not, the run of bare numbers with no
    // nearby label must surface as unmatched rather than be paired to
    // whatever state happens to be closest.
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "KHARTOUM", x: 480, y: 302, width: 45 }),
          item({ text: "408", x: 490, y: 292, width: 15 }),
          item({ text: "10", x: 100, y: 50, width: 10 }),
          item({ text: "500", x: 140, y: 50, width: 15 }),
          item({ text: "1,000", x: 180, y: 50, width: 20 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(
      result.flags.filter((f) => {
        return f.reason === "unmatched_value";
      }),
    ).toHaveLength(3);
  });

  it("reads a figure printed as a number, a suffix and a share", () => {
    // The OCHA funding bar, item for item. Before unit-aware assembly the
    // "M (15%)" became a label, took the 3 for itself, and left WASH empty.
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "WASH", x: 334.34, y: 426.04, width: 16.44 }),
          item({ text: "3", x: 513.06, y: 425.9, width: 3.63 }),
          item({ text: "M", x: 516.7, y: 425.9, width: 5.42 }),
          item({ text: " ", x: 522.11, y: 425.9, width: 0.23 }),
          item({ text: "(15%)", x: 523.77, y: 425.9, width: 15.78 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(result.cells.slice(1)).toEqual([["WASH", "3000000"]]);
    expect(result.rowUnits).toEqual(["n"]);
  });

  it("reports each row's unit beside the cells, never as a column", () => {
    // A map table is [label, value]. A unit column there is noise; the unit
    // still has to reach observations mode, which is what `rowUnits` is for.
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "CFR", x: 100, y: 300, width: 20 }),
          item({ text: "2.6%", x: 100, y: 290, width: 20 }),
          item({ text: "CASES", x: 300, y: 300, width: 30 }),
          item({ text: "83,000", x: 300, y: 290, width: 30 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(result.cells[0]).toEqual(["label", "value"]);
    expect(Object.fromEntries(result.cells.slice(1))).toEqual({
      CFR: "2.6",
      CASES: "83000",
    });
    expect(result.rowUnits).toEqual(["percent", "n"]);
  });

  it("has no unit for a label it found no figure for", () => {
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "KHARTOUM", x: 480, y: 302, width: 45 }),
          item({ text: "408", x: 490, y: 292, width: 15 }),
          item({ text: "ABYEI", x: 100, y: 100, width: 25 }),
        ],
      }),
      { regionId: "r1" },
    );

    // Parallel to the data rows, exactly like `rowProvenance`.
    expect(result.rowUnits).toHaveLength(result.cells.length - 1);
    expect(result.rowUnits).toEqual(["n", undefined]);
  });

  it("records row provenance for the page overlay", () => {
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "KHARTOUM", x: 480, y: 302, width: 45 }),
          item({ text: "408", x: 490, y: 292, width: 15 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(result.rowProvenance).toHaveLength(1);
    expect(result.rowProvenance[0]!.page).toBe(0);
  });

  it("reports rules-based extraction", () => {
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "A", x: 100, y: 300, width: 10 }),
          item({ text: "1", x: 100, y: 290, width: 10 }),
        ],
      }),
      { regionId: "r1" },
    );

    expect(result.extractedBy).toBe("rules");
  });

  it("does not pair a chart title or month names when a plot frame is present", () => {
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "Cholera cases trend", x: 36, y: 198.1, width: 79.5 }),
          item({ text: "10,000", x: 42, y: 180.5, width: 15.2 }),
          item({ text: "0", x: 54.4, y: 91.8, width: 2.8 }),
          item({ text: "1", x: 70.7, y: 80.3, width: 2.8 }),
          item({ text: "2", x: 89.7, y: 80.3, width: 2.8 }),
          item({ text: "January", x: 97.5, y: 64.9, width: 25.4 }),
          item({ text: "February", x: 182, y: 64.9, width: 27.8 }),
        ],
        rules: TREND_RULES,
        bbox: TREND_BBOX,
      }),
      { regionId: "trend" },
    );

    expect(result.cells.slice(1)).toEqual([]);
    expect(
      result.flags.filter((flag) => {
        return flag.reason === "unmatched_value";
      }),
    ).toHaveLength(0);
  });

  it("still pairs a label printed inside the plot", () => {
    const result = extractLabelledGraphic(
      region({
        textItems: [
          item({ text: "Cholera cases trend", x: 36, y: 198.1, width: 79.5 }),
          item({ text: "WASH", x: 200, y: 150, width: 20 }),
          item({ text: "3", x: 220, y: 140, width: 8 }),
        ],
        rules: TREND_RULES,
        bbox: TREND_BBOX,
      }),
      { regionId: "trend" },
    );

    expect(result.cells.slice(1)).toEqual([["WASH", "3"]]);
  });
});
