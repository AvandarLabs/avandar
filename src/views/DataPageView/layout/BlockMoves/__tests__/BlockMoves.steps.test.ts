import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { Transaction } from "@tiptap/pm/state";

const { find } = LayoutPages;

function _begin(parts: readonly LayoutPart[]): Transaction {
  return EditorState.create({ doc: LayoutPages.make(parts) }).tr;
}

function _describe(tr: Transaction): LayoutPart[] {
  tr.doc.check();
  return LayoutPages.describe(tr.doc);
}

describe("BlockMoves by one place", () => {
  /** Every page a block goes through as it moves until it cannot. */
  function _walk(options: {
    page: readonly LayoutPart[];
    id: string;
    offset: -1 | 1;
  }): LayoutPart[][] {
    const { page, id, offset } = options;
    const tr = _begin(page);
    const steps: LayoutPart[][] = [];
    while (
      BlockMoves.moveBlockVertically(tr, { position: find(tr.doc, id), offset })
    ) {
      steps.push(_describe(tr));
    }
    return steps;
  }

  it("goes into a box, out at the other end, and past a row", () => {
    const row = { row: [["r"], ["s"]] };

    expect(
      _walk({ page: ["a", { box: ["b"] }, row], id: "a", offset: 1 }),
    ).toEqual([
      [{ box: ["a", "b"] }, row],
      [{ box: ["b", "a"] }, row],
      [{ box: ["b"] }, "a", row],
      [{ box: ["b"] }, row, "a"],
    ]);
  });

  it("goes up out of a column and leaves the row", () => {
    expect(
      _walk({
        page: ["x", { row: [["a"], ["b", "c"]] }],
        id: "c",
        offset: -1,
      }),
    ).toEqual([
      ["x", { row: [["a"], ["c", "b"]] }],
      ["x", "c", { row: [["a"], ["b"]] }],
      ["c", "x", { row: [["a"], ["b"]] }],
    ]);
  });

  it("goes past a box that cannot hold it", () => {
    const row: LayoutPart = { row: [["r"], ["s"]] };
    const tr = _begin([{ row: [["a"], [{ box: ["b"] }]] }]);
    tr.insert(0, LayoutPages.make([row]).child(0));

    BlockMoves.moveBlockVertically(tr, { position: 0, offset: 1 });

    expect(_describe(tr)).toEqual([{ row: [["a"], [{ box: ["b"] }]] }, row]);
  });

  it("goes sideways to the bottom of the next column", () => {
    const tr = _begin([{ row: [["a", "b"], ["c"]] }]);

    BlockMoves.moveBlockSideways(tr, {
      position: find(tr.doc, "a"),
      side: "after",
    });

    expect(_describe(tr)).toEqual([{ row: [["b"], ["c", "a"]] }]);
    expect(LayoutPages.getSelected(tr.selection)).toBe("a");
    expect(
      BlockMoves.moveBlockSideways(tr, {
        position: find(tr.doc, "a"),
        side: "after",
      }),
    ).toBe(false);
  });

  it("builds a tall block beside two stacked ones", () => {
    const tr = _begin(["#map", "a", "b"]);

    BlockMoves.placeBesidePrevious(tr, find(tr.doc, "a"));
    BlockMoves.placeBesidePrevious(tr, find(tr.doc, "b"));
    BlockMoves.moveBlockSideways(tr, {
      position: find(tr.doc, "b"),
      side: "before",
    });

    expect(_describe(tr)).toEqual([{ row: [["#map"], ["a", "b"]] }]);
  });

  it("builds four in a row, then two by two", () => {
    const tr = _begin(["a", "b", "c", "d"]);
    ["b", "c", "d"].forEach((id) => {
      BlockMoves.placeBesidePrevious(tr, find(tr.doc, id));
    });
    expect(_describe(tr)).toEqual([{ row: [["a"], ["b"], ["c"], ["d"]] }]);

    BlockMoves.moveBlockVertically(tr, {
      position: find(tr.doc, "c"),
      offset: 1,
    });
    BlockMoves.moveBlockVertically(tr, {
      position: find(tr.doc, "d"),
      offset: 1,
    });
    // "d" leaves below the row, above "c".
    BlockMoves.placeBesidePrevious(tr, find(tr.doc, "c"));

    expect(_describe(tr)).toEqual([
      { row: [["a"], ["b"]] },
      { row: [["d"], ["c"]] },
    ]);
  });
});

describe("BlockMoves copies and removals", () => {
  it("adds a copy below and selects it", () => {
    const tr = _begin([{ row: [["#a"], ["b"]] }]);

    const copy = BlockMoves.duplicateBlock(tr, find(tr.doc, "#a"));

    expect(_describe(tr)).toEqual([{ row: [["#a", "#a"], ["b"]] }]);
    expect(tr.selection.from).toBe(copy);
  });

  it("removes a column with its last block, and a row with its last two", () => {
    const tr = _begin(["x", { row: [["a"], ["b"], ["c"]] }]);

    BlockMoves.removeBlock(tr, find(tr.doc, "b"));
    expect(_describe(tr)).toEqual(["x", { row: [["a"], ["c"]] }]);

    BlockMoves.removeBlock(tr, find(tr.doc, "a"));
    expect(_describe(tr)).toEqual(["x", "c"]);
  });

  it("leaves a blank line on an emptied page", () => {
    const tr = _begin(["a"]);

    BlockMoves.removeBlock(tr, 0);

    expect(_describe(tr)).toEqual([""]);
  });
});
