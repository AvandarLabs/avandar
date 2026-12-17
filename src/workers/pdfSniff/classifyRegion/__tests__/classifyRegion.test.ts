import { describe, expect, it } from "vitest";
import { classifyRegion } from "../classifyRegion";
import type {
  RegionGeometry,
  RuleSegment,
  TextItem,
} from "../../pdfSniff.types";

function item({
  text,
  x,
  y,
  fontName = "body",
}: {
  text: string;
  x: number;
  y: number;
  fontName?: string;
}): TextItem {
  return {
    text,
    x,
    y,
    width: text.length * 5,
    height: 9,
    fontName,
    unmappedCharRatio: 0,
  };
}

function region({
  textItems,
  rules = [],
}: {
  textItems: readonly TextItem[];
  rules?: readonly RuleSegment[];
}): RegionGeometry {
  return { pageIndex: 0, bbox: [0, 0, 600, 700], textItems, rules, marks: [] };
}

describe("classifyRegion", () => {
  it("calls a ruled region whose text lines up a grid table", () => {
    const result = classifyRegion(
      region({
        textItems: [
          item({ text: "District", x: 100, y: 600 }),
          item({ text: "Cases", x: 250, y: 600 }),
          item({ text: "Gao", x: 100, y: 580 }),
          item({ text: "1204", x: 250, y: 580 }),
        ],
        rules: [
          { orientation: "horizontal", position: 590, span: [90, 400] },
          { orientation: "horizontal", position: 570, span: [90, 400] },
          { orientation: "vertical", position: 240, span: [560, 610] },
        ],
      }),
    );

    expect(result.shape).toBe("grid_table");
    expect(result.confidence).toBe("high");
    expect(result.evidence.join(" ")).toMatch(/ruling lines/i);
    expect(result.evidence.join(" ")).toMatch(/2 columns/i);
  });

  it("calls scattered short labels and numbers a labelled graphic", () => {
    const result = classifyRegion(
      region({
        textItems: [
          item({ text: "KHARTOUM", x: 480, y: 302 }),
          item({ text: "408", x: 490, y: 292 }),
          item({ text: "KASSALA", x: 560, y: 402 }),
          item({ text: "200", x: 566, y: 392 }),
          item({ text: "SENNAR", x: 300, y: 500 }),
          item({ text: "202", x: 306, y: 490 }),
        ],
      }),
    );

    expect(result.shape).toBe("labelled_graphic");
    expect(result.evidence.join(" ")).toMatch(
      /scattered rather than tabulated/i,
    );
    // No marks, so nothing says what it was drawn as. The import UI reads this
    // to decide whether to call the region a chart or only a graphic.
    expect(result.graphicKind).toBe("unknown");
  });

  it("does not call a ruled graphic a grid table", () => {
    // The choropleth's shape, in miniature: a frame and a graticule reach the
    // geometry as ruling lines, but the labels they surround are scattered
    // across the map rather than lined up in columns. Rules alone used to be
    // enough for `grid_table`, and `extractGridTable` then returned no rows
    // at all for exactly this region.
    const result = classifyRegion(
      region({
        textItems: [
          item({ text: "KHARTOUM", x: 480, y: 302 }),
          item({ text: "408", x: 490, y: 292 }),
          item({ text: "KASSALA", x: 560, y: 402 }),
          item({ text: "200", x: 566, y: 392 }),
          item({ text: "SENNAR", x: 300, y: 500 }),
          item({ text: "202", x: 306, y: 490 }),
        ],
        rules: [
          { orientation: "horizontal", position: 590, span: [40, 560] },
          { orientation: "horizontal", position: 250, span: [40, 560] },
          { orientation: "horizontal", position: 430, span: [120, 180] },
          { orientation: "vertical", position: 40, span: [250, 590] },
        ],
      }),
    );

    expect(result.shape).toBe("labelled_graphic");
    expect(result.evidence.join(" ")).toMatch(
      /borders or gridlines rather than a table's rules/i,
    );
  });

  it("says why it discounted the ruling lines", () => {
    // The rules are the first thing the user sees in the region, so a verdict
    // that ignores them has to say so or it reads as a mistake.
    const result = classifyRegion(
      region({
        textItems: [
          item({
            text: "In June, 21,563 cases and 388 deaths have been reported across",
            x: 100,
            y: 600,
          }),
          item({
            text: "the state, including 13 cases in West Darfur.",
            x: 100,
            y: 580,
          }),
        ],
        rules: [
          { orientation: "horizontal", position: 620, span: [90, 500] },
          { orientation: "horizontal", position: 560, span: [90, 500] },
        ],
      }),
    );

    expect(result.shape).toBe("prose_measures");
    expect(result.evidence.join(" ")).toMatch(/2 horizontal ruling lines/i);
  });

  it("calls run-in labels repeating blocks", () => {
    const result = classifyRegion(
      region({
        textItems: [
          item({ text: "1. Surveillance", x: 100, y: 500, fontName: "bold" }),
          item({
            text: "Responses: To strengthen surveillance work",
            x: 100,
            y: 480,
          }),
          item({
            text: "Challenges: Reporting delays hinder things",
            x: 100,
            y: 460,
          }),
        ],
      }),
    );

    expect(result.shape).toBe("repeating_blocks");
  });

  it("calls running sentences prose measures", () => {
    const result = classifyRegion(
      region({
        textItems: [
          item({
            text: "In June, 21,563 cases and 388 deaths have been reported across",
            x: 100,
            y: 600,
          }),
          item({
            text: "the state, including 13 suspected cases in West Darfur.",
            x: 100,
            y: 580,
          }),
        ],
      }),
    );

    expect(result.shape).toBe("prose_measures");
  });

  it("reports low confidence when the region is ambiguous", () => {
    const result = classifyRegion(
      region({ textItems: [item({ text: "Something", x: 100, y: 600 })] }),
    );

    expect(result.confidence).toBe("low");
  });

  it("always returns at least one line of evidence", () => {
    const result = classifyRegion(
      region({ textItems: [item({ text: "x", x: 1, y: 1 })] }),
    );

    expect(result.evidence.length).toBeGreaterThan(0);
  });
});
