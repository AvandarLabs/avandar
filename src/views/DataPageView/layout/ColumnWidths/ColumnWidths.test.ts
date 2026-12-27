import { describe, expect, it } from "vitest";
import { ColumnWidths } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";

const HALVES = { widths: [600, 600], index: 0 };

function _getStops(gap: { widths: number[]; index: number }): number[] {
  return ColumnWidths.getSnapPoints(gap).map(({ boundary }) => {
    return boundary;
  });
}

describe("ColumnWidths", () => {
  it("fills the row with whole widths, whatever they were", () => {
    expect(ColumnWidths.toFullRow([1, 1, 1])).toEqual([400, 400, 400]);
    expect(ColumnWidths.toFullRow([300, 300, 200])).toEqual([450, 450, 300]);
    expect(ColumnWidths.makeEqual(7)).toEqual([
      172, 172, 172, 171, 171, 171, 171,
    ]);
  });

  it("never leaves a column without width", () => {
    expect(
      ColumnWidths.toFullRow([1, 5000]).every((width) => {
        return width > 0;
      }),
    ).toBe(true);
  });

  it("stops a gap at quarters and thirds, and where two columns are equal", () => {
    expect(_getStops(HALVES)).toEqual([300, 400, 600, 800, 900]);
    expect(_getStops({ widths: [200, 500, 500], index: 1 })).toEqual([
      400, 600, 700, 800, 900,
    ]);
  });

  it("snaps a dragged gap to a stop that is close enough", () => {
    const snapPoints = ColumnWidths.getSnapPoints(HALVES);

    expect(
      ColumnWidths.getSnappedBoundary({
        ...HALVES,
        boundary: 790.4,
        snapPoints,
        snapDistance: 16,
      }),
    ).toEqual({ boundary: 800, snap: { boundary: 800, source: "fraction" } });
    expect(
      ColumnWidths.getSnappedBoundary({
        ...HALVES,
        boundary: 790.4,
        snapPoints,
        snapDistance: 0,
      }),
    ).toEqual({ boundary: 790, snap: undefined });
  });

  it("leaves room to resize narrow neighbors between a stop and the limits", () => {
    const gap = {
      widths: Array.from({ length: 20 }, () => {
        return 60;
      }),
      index: 18,
    };
    const snapPoints = ColumnWidths.getSnapPoints(gap);

    expect(
      ColumnWidths.getSnappedBoundary({
        ...gap,
        boundary: 1144,
        snapPoints,
        snapDistance: 55,
      }),
    ).toEqual({ boundary: 1140, snap: { boundary: 1140, source: "fraction" } });
    expect(
      ColumnWidths.getSnappedBoundary({
        ...gap,
        boundary: 1156,
        snapPoints,
        snapDistance: 55,
      }),
    ).toEqual({ boundary: 1156, snap: undefined });
  });

  it("finds the next stop on either side of a gap", () => {
    const snapPoints = ColumnWidths.getSnapPoints(HALVES);

    expect(
      ColumnWidths.getNextStop({ ...HALVES, snapPoints, side: "after" }),
    ).toBe(800);
    expect(
      ColumnWidths.getNextStop({ ...HALVES, snapPoints, side: "before" }),
    ).toBe(400);
    expect(
      ColumnWidths.getNextStop({
        widths: [900, 300],
        index: 0,
        snapPoints,
        side: "after",
      }),
    ).toBeUndefined();
  });

  it("moves only the two columns beside a gap, and keeps both usable", () => {
    expect(
      ColumnWidths.withMovedBoundary({
        widths: [400, 400, 400],
        index: 1,
        boundary: 1190,
      }),
    ).toEqual([400, 680, 120]);
  });

  it("gives a new column an equal share and keeps the others' proportions", () => {
    expect(
      ColumnWidths.withInsertedColumn({ widths: [900, 300], index: 1 }),
    ).toEqual([600, 400, 200]);
  });
});
