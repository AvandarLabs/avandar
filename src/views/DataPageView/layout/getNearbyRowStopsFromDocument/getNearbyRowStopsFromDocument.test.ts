import { describe, expect, it } from "vitest";
import { ColumnWidths } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { getNearbyRowStopsFromDocument } from "@/views/DataPageView/layout/getNearbyRowStopsFromDocument/getNearbyRowStopsFromDocument";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";

function _makeRow(widths: number[]): LayoutPart {
  return {
    row: widths.map((_width, index) => {
      return [`${widths.join("-")}-${index}`];
    }),
    widths,
  };
}

const DOC = LayoutPages.make([
  _makeRow([200, 1000]),
  _makeRow([500, 700]),
  "a heading",
  _makeRow([600, 600]),
  _makeRow([500, 300, 400]),
]);
const ABOVE = LayoutPages.find(DOC, "row-page-1");
const ROW = LayoutPages.find(DOC, "row-page-3");
const BELOW = LayoutPages.find(DOC, "row-page-4");

function _getStops(isNear: (position: number) => boolean) {
  return getNearbyRowStopsFromDocument({ doc: DOC, rowPosition: ROW, isNear });
}

describe("getNearbyRowStopsFromDocument", () => {
  it("lines up with the nearest row above and below, past other blocks", () => {
    expect(
      _getStops(() => {
        return true;
      }),
    ).toEqual([
      { boundary: 500, source: "row", rowPositions: [ABOVE, BELOW] },
      { boundary: 800, source: "row", rowPositions: [BELOW] },
    ]);
  });

  it("leaves out a row that is too far away", () => {
    expect(
      _getStops((position) => {
        return position === ABOVE;
      }),
    ).toEqual([{ boundary: 500, source: "row", rowPositions: [ABOVE] }]);
  });
});

describe("getNearbyRowStopsFromDocument with more columns than can be made", () => {
  const doc = LayoutPages.make([
    _makeRow([600, 600]),
    _makeRow([100, 200, 100, 200, 100, 200, 300]),
    _makeRow([200, 200, 200, 200, 200, 200]),
  ]);
  const getStops = (row: string) => {
    return getNearbyRowStopsFromDocument({
      doc,
      rowPosition: LayoutPages.find(doc, row),
      isNear: () => {
        return true;
      },
    });
  };

  it("lines no other row up with such a row", () => {
    expect([getStops("row-page-0"), getStops("row-page-2")]).toEqual([[], []]);
  });

  it("lines such a row up with no other row", () => {
    expect(getStops("row-page-1")).toEqual([]);
  });
});

describe("ColumnWidths.withRowStops", () => {
  it("names the row where a row and a common split share a stop", () => {
    const stops = ColumnWidths.withRowStops({
      widths: [600, 600],
      index: 0,
      rowStops: [
        { boundary: 500, source: "row", rowPositions: [ABOVE] },
        { boundary: 800, source: "row", rowPositions: [BELOW] },
      ],
    });

    expect(
      stops.map(({ boundary, source }) => {
        return `${boundary} ${source}`;
      }),
    ).toEqual([
      "300 fraction",
      "400 fraction",
      "500 row",
      "600 fraction",
      "800 row",
      "900 fraction",
    ]);
  });
});
