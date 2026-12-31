/** Finds valid drop targets and their indicators for page geometry. */
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { findDropTarget } from "@/views/DataPageView/layout/findDropTarget/findDropTarget";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { makePageGeometry } from "@/views/DataPageView/layout/fixtures/makePageGeometry";
import type { BlockDrop } from "@/views/DataPageView/layout/findDropTarget/findDropTarget";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { PageDirection } from "@/views/DataPageView/layout/LogicalAxis/LogicalAxis";

type Drag = {
  page: readonly LayoutPart[];

  /** The block that is dragged. */
  id: string;
  x: number;
  y: number;
  direction?: PageDirection;
  isNarrow?: boolean;
};

function _drag({ page, id, x, y, direction = "ltr", isNarrow }: Drag): {
  drop: BlockDrop | undefined;
  result: LayoutPart[] | "nothing";
} {
  const { tr } = EditorState.create({ doc: LayoutPages.make(page) });
  const from = LayoutPages.find(tr.doc, id);
  const drop = findDropTarget({
    page: makePageGeometry(tr.doc, { isNarrow }),
    pointer: { x, y },
    direction,
    itemSize: { width: 300, height: 80 },
    checkMove: (target) => {
      return BlockMoves.checkMove({ doc: tr.doc, from, target });
    },
  });
  if (!drop) {
    return { drop, result: "nothing" };
  }
  BlockMoves.moveBlock(tr, { from, target: drop.target });
  return { drop, result: LayoutPages.describe(tr.doc) };
}

/** "a" is from 0 to 100, the row from 120 to 340, and "z" from 360 to 460. */
const PAGE: LayoutPart[] = ["a", { row: [["b", "c"], ["d"]] }, "z"];

describe("findDropTarget", () => {
  it.each<{ place: string; x: number; y: number; result: LayoutPart[] }>([
    {
      place: "above the first block",
      x: 400,
      y: -30,
      result: ["z", "a", { row: [["b", "c"], ["d"]] }],
    },
    {
      place: "over the upper half of a block, away from its sides",
      x: 400,
      y: 30,
      result: ["z", "a", { row: [["b", "c"], ["d"]] }],
    },
    {
      place: "over the lower half of a block",
      x: 400,
      y: 70,
      result: ["a", "z", { row: [["b", "c"], ["d"]] }],
    },
    {
      place: "near the start of a block",
      x: 40,
      y: 50,
      result: [{ row: [["z"], ["a"]] }, { row: [["b", "c"], ["d"]] }],
    },
    {
      place: "in the margin past the end of a block",
      x: 830,
      y: 50,
      result: [{ row: [["a"], ["z"]] }, { row: [["b", "c"], ["d"]] }],
    },
    {
      place: "between two blocks of a column",
      x: 190,
      y: 230,
      result: ["a", { row: [["b", "z", "c"], ["d"]] }],
    },
    {
      place: "in the empty part of a shorter column",
      x: 610,
      y: 300,
      result: [
        "a",
        {
          row: [
            ["b", "c"],
            ["d", "z"],
          ],
        },
      ],
    },
    {
      place: "in the gap between two columns",
      x: 400,
      y: 200,
      result: ["a", { row: [["b", "c"], ["z"], ["d"]] }],
    },
    {
      place: "at the end of a row",
      x: 780,
      y: 200,
      result: ["a", { row: [["b", "c"], ["d"], ["z"]] }],
    },
    {
      place: "at the top edge of a row, which is above it",
      x: 190,
      y: 125,
      result: ["a", "z", { row: [["b", "c"], ["d"]] }],
    },
  ])("drops $place", ({ x, y, result }) => {
    expect(_drag({ page: PAGE, id: "z", x, y }).result).toEqual(result);
  });

  it("stacks an adjacent block on the inner row edge", () => {
    const drag = _drag({ page: PAGE, id: "z", x: 610, y: 332 });
    expect(drag.result).toEqual([
      "a",
      {
        row: [
          ["b", "c"],
          ["d", "z"],
        ],
      },
    ]);
    expect(drag.drop?.indicator.width).toBe(380);
    expect(_drag({ page: PAGE, id: "z", x: 610, y: 350 }).result).toBe(
      "nothing",
    );
  });

  it("stacks at the mirrored row edge and preserves a full-width top edge", () => {
    const mirrored = _drag({
      page: PAGE,
      id: "z",
      x: 610,
      y: 332,
      direction: "rtl",
    });
    expect(mirrored.result).toEqual([
      "a",
      {
        row: [
          ["b", "c"],
          ["d", "z"],
        ],
      },
    ]);
    expect(mirrored.drop?.indicator.width).toBe(380);
    const top = _drag({ page: PAGE, id: "z", x: 190, y: 125 });
    expect(top.drop?.indicator.width).toBe(800);
  });

  it("mirrors the sides in a page that reads from right to left", () => {
    const drag = _drag({ page: PAGE, id: "z", x: 40, y: 50, direction: "rtl" });

    expect(drag.result).toEqual([
      { row: [["a"], ["z"]] },
      { row: [["b", "c"], ["d"]] },
    ]);
  });

  it("does nothing where letting go would change nothing", () => {
    expect(_drag({ page: PAGE, id: "z", x: 400, y: 380 }).result).toBe(
      "nothing",
    );
    expect(_drag({ page: PAGE, id: "a", x: 400, y: 110 }).result).toBe(
      "nothing",
    );
  });

  it("drops into a box, and beside it from its margin", () => {
    // The box is from 0 to 160 and what is in it from 30 to 130.
    const page: LayoutPart[] = [{ box: ["a"] }, "z"];

    expect(_drag({ page, id: "z", x: 400, y: 110 }).result).toEqual([
      { box: ["a", "z"] },
    ]);
    expect(_drag({ page, id: "z", x: 60, y: 80 }).result).toEqual([
      { box: [{ row: [["z"], ["a"]] }] },
    ]);
    expect(_drag({ page, id: "z", x: -20, y: 80 }).result).toEqual([
      { row: [["z"], [{ box: ["a"] }]] },
    ]);
    expect(_drag({ page, id: "z", x: 400, y: 5 }).result).toEqual([
      "z",
      { box: ["a"] },
    ]);
  });

  it("drops a row above or below what it cannot go into or beside", () => {
    const row: LayoutPart = { row: [["r"], ["s"]] };
    const page: LayoutPart[] = [{ row: [["b"], ["c"]] }, row];

    expect(_drag({ page, id: "row-page-1", x: 20, y: 30 }).result).toEqual([
      row,
      { row: [["b"], ["c"]] },
    ]);
  });

  it("offers no seventh column", () => {
    const columns = ["b", "c", "d", "e", "f", "g"].map((id) => {
      return [id];
    });

    expect(
      _drag({ page: [{ row: columns }, "z"], id: "z", x: 800, y: 40 }).result,
    ).toEqual([{ row: [...columns.slice(0, 5), ["z", "g"]] }]);
  });

  it.each([
    { place: "in the middle", x: 400 },
    { place: "at the side, where no column fits", x: 20 },
  ])("finds the column of a narrow page $place", ({ x }) => {
    // "b" and "c" are from 120 to 340, and "d" below them from 360 to 460.
    const drag = _drag({ page: PAGE, id: "a", x, y: 430, isNarrow: true });

    expect(drag.result).toEqual([
      {
        row: [
          ["b", "c"],
          ["d", "a"],
        ],
      },
      "z",
    ]);
  });

  it("draws the line between columns, as tall as the row", () => {
    const { drop } = _drag({ page: PAGE, id: "z", x: 400, y: 200 });

    expect(drop?.indicator).toEqual({
      left: 398.5,
      top: 120,
      width: 3,
      height: 220,
    });
  });

  it("draws the line halfway between two blocks, as wide as the column", () => {
    const { drop } = _drag({ page: PAGE, id: "z", x: 190, y: 230 });

    expect(drop?.indicator).toEqual({
      left: 0,
      top: 228.5,
      width: 380,
      height: 3,
    });
  });

  it.each([0, 150])("matches a narrow block at the page edge y=%i", (y) => {
    const rect = { left: 50, top: 20, width: 480, height: 100 };
    const drop = findDropTarget({
      page: {
        rect: { ...rect, left: 0, width: 800 },
        lines: [{ kind: "block", position: 0, nodeSize: 3, rect, stacks: [] }],
        canHoldRows: true,
      },
      pointer: { x: 200, y },
      itemSize: { width: 400, height: 100 },
      direction: "ltr",
      checkMove: () => {
        return "ok";
      },
    });

    expect(drop?.indicator).toMatchObject({ left: 50, width: 480 });
  });

  it("returns no target for an empty stack", () => {
    expect(
      findDropTarget({
        page: {
          rect: { left: 0, top: 0, width: 800, height: 0 },
          lines: [],
          canHoldRows: true,
        },
        pointer: { x: 400, y: 10 },
        itemSize: { width: 400, height: 100 },
        direction: "ltr",
        checkMove: () => {
          return "ok";
        },
      }),
    ).toBeUndefined();
  });
});

describe("findDropTarget on a canvas area", () => {
  // The area is from 120 to 520, and 800 wide, so 3 pixels are 2 units.
  const CANVAS_PAGE: LayoutPart[] = ["a", { canvas: [["b"]] }, "z"];

  it("puts a block where the pointer holds its corner", () => {
    const { drop, result } = _drag({
      page: CANVAS_PAGE,
      id: "z",
      x: 416,
      y: 336,
    });

    expect(result).toEqual(["a", { canvas: [["b"], ["z"]] }]);
    expect(drop?.target).toMatchObject({
      box: { x: 600, y: 200, width: 300, height: 80 },
    });
    expect(drop?.indicator).toEqual({
      left: 400,
      top: 320,
      width: 200,
      height: 80,
    });
  });

  it("holds the other corner on a page read from the right", () => {
    const { drop } = _drag({
      page: CANVAS_PAGE,
      id: "z",
      x: 584,
      y: 336,
      direction: "rtl",
    });

    expect(drop?.target).toMatchObject({ box: { x: 300, width: 300 } });
  });

  it("goes above the area at its top edge, not onto it", () => {
    const page: LayoutPart[] = [{ canvas: [["b"]] }, "z"];

    expect(_drag({ page, id: "z", x: 400, y: 4 }).result).toEqual([
      "z",
      { canvas: [["b"]] },
    ]);
  });

  it("does not take a row, which goes above or below", () => {
    const page: LayoutPart[] = [{ canvas: [] }, { row: [["b"], ["c"]] }];

    expect(_drag({ page, id: "row-page-1", x: 400, y: 100 }).result).toEqual([
      { row: [["b"], ["c"]] },
      { canvas: [] },
    ]);
  });
});
