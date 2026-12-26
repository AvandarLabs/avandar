import { describe, expect, it } from "vitest";
import { extractGridTable } from "./extractGridTable";
import type { RegionGeometry, TextItem } from "../../pdfSniff.types";

function item({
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

const TABLE: readonly TextItem[] = [
  item({ text: "District", x: 100, y: 600 }),
  item({ text: "Cases", x: 250, y: 600 }),
  item({ text: "Deaths", x: 400, y: 600 }),
  item({ text: "Gao", x: 100, y: 580 }),
  item({ text: "1,204", x: 250, y: 580 }),
  item({ text: "31", x: 400, y: 580 }),
  item({ text: "Mopti", x: 100, y: 560 }),
  item({ text: "987", x: 250, y: 560 }),
  item({ text: "22", x: 400, y: 560 }),
];

function region(textItems = TABLE): RegionGeometry {
  return {
    pageIndex: 0,
    bbox: [80, 550, 500, 620],
    textItems,
    rules: [],
    marks: [],
  };
}

describe("extractGridTable", () => {
  it("reads rows and columns from alignment when no grid is supplied", () => {
    const result = extractGridTable(region(), { regionId: "r1" });

    expect(result.cells).toEqual([
      ["District", "Cases", "Deaths"],
      ["Gao", "1204", "31"],
      ["Mopti", "987", "22"],
    ]);
  });

  it("uses a supplied grid in preference to deriving one", () => {
    // A detector reports the grid it showed the user. Re-deriving it here
    // could land on different boundaries than the outline they approved.
    const result = extractGridTable(region(), {
      regionId: "r1",
      gridX: [90, 240, 390],
    });

    expect(result.cells[0]).toEqual(["District", "Cases", "Deaths"]);
  });

  it("normalises cell values", () => {
    const result = extractGridTable(region(), { regionId: "r1" });

    // 1,204 loses its separator; nothing else changes.
    expect(result.cells[1]![1]).toBe("1204");
  });

  it("honours an explicit header row count", () => {
    const result = extractGridTable(region(), {
      regionId: "r1",
      headerRows: 2,
    });

    expect(result.headerRows).toBe(2);
  });

  it("defaults to one header row", () => {
    expect(extractGridTable(region(), { regionId: "r1" }).headerRows).toBe(1);
  });

  it("records provenance per row", () => {
    const result = extractGridTable(region(), { regionId: "r1" });

    // Two data rows after the header.
    expect(result.rowProvenance).toHaveLength(2);
  });

  it("returns an empty table for a region with no aligned text", () => {
    const result = extractGridTable(
      region([item({ text: "just one thing", x: 100, y: 600 })]),
      {
        regionId: "r1",
      },
    );

    expect(result.cells).toEqual([]);
  });
});
