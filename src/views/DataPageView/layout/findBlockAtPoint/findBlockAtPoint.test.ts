/** Finds the blocks whose handles correspond to a pointer. */
import { describe, expect, it } from "vitest";
import { findBlockAtPoint } from "@/views/DataPageView/layout/findBlockAtPoint/findBlockAtPoint";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { makePageGeometry } from "@/views/DataPageView/layout/fixtures/makePageGeometry";

// "a" is from 0 to 100, the row from 120 to 340, and the box from 360 to 520.
const DOC = LayoutPages.make([
  "a",
  { row: [["b", "c"], ["d"]] },
  { box: ["e"] },
]);

function _getIds(options: { x: number; y: number; direction?: "ltr" | "rtl" }) {
  const { x, y, direction = "ltr" } = options;
  const { line, inner } = findBlockAtPoint({
    page: makePageGeometry(DOC),
    point: { x, y },
    direction,
  });
  return [line, inner].map((found) => {
    return found ? DOC.nodeAt(found.position)!.attrs.id : undefined;
  });
}

describe("findBlockAtPoint", () => {
  it.each([
    { place: "a block", x: 400, y: 50, ids: ["a", undefined] },
    { place: "the margin beside it", x: -50, y: 50, ids: ["a", undefined] },
    { place: "a block in a column", x: 100, y: 300, ids: ["row-page-1", "c"] },
    {
      place: "the grip beside a block in a column",
      x: -20,
      y: 300,
      ids: ["row-page-1", "c"],
    },
    {
      place: "the grip in the gap between two columns",
      x: 400,
      y: 180,
      ids: ["row-page-1", "d"],
    },
    {
      place: "the empty part of a column",
      x: 700,
      y: 320,
      ids: ["row-page-1", undefined],
    },
    {
      place: "the margin beside a row",
      x: -50,
      y: 300,
      ids: ["row-page-1", undefined],
    },
    { place: "a block in a box", x: 400, y: 440, ids: ["box-page-2", "e"] },
    {
      place: "above a box's contents",
      x: 400,
      y: 370,
      ids: ["box-page-2", undefined],
    },
    {
      place: "the edge of a box, past the grips in it",
      x: 2,
      y: 440,
      ids: ["box-page-2", undefined],
    },
    {
      place: "far below the page",
      x: 400,
      y: 700,
      ids: [undefined, undefined],
    },
  ])("finds the blocks at $place", ({ x, y, ids }) => {
    expect(_getIds({ x, y })).toEqual(ids);
  });

  it("finds a grip on the other side in a page read from right to left", () => {
    expect(_getIds({ x: 400, y: 180, direction: "rtl" })).toEqual([
      "row-page-1",
      "b",
    ]);
  });
  it("finds the block in the upper column when columns are stacked", () => {
    const { inner } = findBlockAtPoint({
      page: makePageGeometry(DOC, { isNarrow: true }),
      point: { x: 400, y: 180 },
      direction: "ltr",
    });

    expect(inner && DOC.nodeAt(inner.position)?.attrs.id).toBe("b");
  });
});

describe("findBlockAtPoint on a canvas area", () => {
  it.each([
    { place: "where two items overlap", x: 250, y: 60, id: "item-page-0-1" },
    { place: "over the lower one alone", x: 20, y: 20, id: "item-page-0-0" },
    { place: "beside both", x: 700, y: 60, id: undefined },
  ])("finds the topmost item $place", ({ x, y, id }) => {
    const box = { x: 0, y: 0, width: 600, height: 100 };
    const doc = LayoutPages.make([
      {
        canvas: [["a"], ["b"]],
        boxes: [box, { ...box, x: 300, y: 40 }],
      },
    ]);

    const { line, inner } = findBlockAtPoint({
      page: makePageGeometry(doc),
      point: { x, y },
      direction: "ltr",
    });

    expect(line?.kind).toBe("canvas");
    expect(inner && doc.nodeAt(inner.position)!.attrs.id).toBe(id);
  });
});
