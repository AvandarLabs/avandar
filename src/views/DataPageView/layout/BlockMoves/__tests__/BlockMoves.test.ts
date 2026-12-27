import { history, undo } from "@tiptap/pm/history";
import { Fragment } from "@tiptap/pm/model";
import { EditorState, NodeSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { BlockDropTarget } from "@/views/DataPageView/layout/PageGeometry.types";
import type { Transaction } from "@tiptap/pm/state";

const { find } = LayoutPages;

type GetTarget = (tr: Transaction) => BlockDropTarget;

type CheckedMove = {
  name: string;
  page: LayoutPart[];
  id: string;
  getTarget: GetTarget;
  expected: "ok" | "same" | "impossible";
};

function _begin(parts: readonly LayoutPart[]): Transaction {
  return EditorState.create({ doc: LayoutPages.make(parts) }).tr;
}

function _describe(tr: Transaction): LayoutPart[] {
  tr.doc.check();
  return LayoutPages.describe(tr.doc);
}

/** Moves the block `id` to a target that depends on the page. */
function _move(options: {
  page: readonly LayoutPart[];
  id: string;
  getTarget: GetTarget;
}): Transaction {
  const tr = _begin(options.page);
  const from = find(tr.doc, options.id);
  BlockMoves.moveBlock(tr, { from, target: options.getTarget(tr) });
  return tr;
}

function _above(id: string): GetTarget {
  return (tr: Transaction): BlockDropTarget => {
    return { type: "insert", position: find(tr.doc, id) };
  };
}

function _beside(options: { id: string; side: "before" | "after" }): GetTarget {
  const { id, side } = options;
  return (tr: Transaction): BlockDropTarget => {
    return { type: "besideBlock", position: find(tr.doc, id), side };
  };
}

function _asColumn(options: { rowId: string; columnIndex: number }): GetTarget {
  const { rowId, columnIndex } = options;
  return (tr: Transaction): BlockDropTarget => {
    return {
      type: "besideColumn",
      rowPosition: find(tr.doc, rowId),
      columnIndex,
    };
  };
}

describe("BlockMoves.moveBlock", () => {
  it("moves a block above another and selects it whole", () => {
    const tr = _move({
      page: ["a", "b", "#c"],
      id: "#c",
      getTarget: _above("a"),
    });

    expect(_describe(tr)).toEqual(["#c", "a", "b"]);
    expect(LayoutPages.getSelected(tr.selection)).toBe("#c");
  });

  it("makes a row of two blocks, each with half the width", () => {
    const tr = _move({
      page: ["a", "b"],
      id: "b",
      getTarget: _beside({ id: "a", side: "before" }),
    });

    expect(_describe(tr)).toEqual([{ row: [["b"], ["a"]] }]);
    expect(PageRows.getColumnWidths(tr.doc.child(0))).toEqual([600, 600]);
    expect(LayoutPages.getSelected(tr.selection)).toBe("b");
  });

  it("adds a column with an equal share of the row", () => {
    const tr = _move({
      page: [{ row: [["a"], ["b"]], widths: [900, 300] }, "c"],
      id: "c",
      getTarget: _asColumn({ rowId: "row-page-0", columnIndex: 1 }),
    });

    expect(_describe(tr)).toEqual([{ row: [["a"], ["c"], ["b"]] }]);
    expect(PageRows.getColumnWidths(tr.doc.child(0))).toEqual([600, 400, 200]);
  });

  it("removes a column when its last block leaves", () => {
    const tr = _move({
      page: ["x", { row: [["a"], ["b"], ["c"]] }],
      id: "b",
      getTarget: _above("x"),
    });

    expect(_describe(tr)).toEqual(["b", "x", { row: [["a"], ["c"]] }]);
    expect(PageRows.getColumnWidths(tr.doc.child(2))).toEqual([600, 600]);
  });

  it("takes a row apart when one column is left", () => {
    const tr = _move({
      page: [{ row: [["a"], ["b", "c"]] }],
      id: "a",
      getTarget: _above("b"),
    });

    expect(_describe(tr)).toEqual(["a", "b", "c"]);
    expect(LayoutPages.getSelected(tr.selection)).toBe("a");
  });

  it("reorders columns and keeps their widths", () => {
    const tr = _move({
      page: [{ row: [["a"], ["b"], ["c"]], widths: [600, 200, 400] }],
      id: "a",
      getTarget: _asColumn({ rowId: "row-page-0", columnIndex: 3 }),
    });

    expect(_describe(tr)).toEqual([{ row: [["b"], ["c"], ["a"]] }]);
    expect(PageRows.getColumnWidths(tr.doc.child(0))).toEqual([200, 400, 600]);
    expect(LayoutPages.getSelected(tr.selection)).toBe("a");
  });

  it.each([0, 2])("selects the moved locked block from column %i", (index) => {
    const columns =
      index === 0 ? [["?a"], ["b"], ["c"]] : [["b"], ["c"], ["?a"]];
    const tr = _move({
      page: [{ row: columns }, "?other"],
      id: "?a",
      getTarget: _asColumn({
        rowId: "row-page-0",
        columnIndex: index === 0 ? 3 : 0,
      }),
    });
    expect(LayoutPages.getSelected(tr.selection)).toBe("?a");
    BlockMoves.removeBlock(tr, tr.selection.from);
    expect(_describe(tr)).toContain("?other");
  });

  it.each([0, 2])(
    "keeps the selected locked block distinct from later list items from column %i",
    (index) => {
      const columns =
        index === 0 ? [["?a"], ["b"], ["c"]] : [["b"], ["c"], ["?a"]];
      const initial = LayoutPages.make([{ row: columns }, "?other"]);
      const { schema } = initial.type;
      const list = schema.nodes.bulletList!.create(null, [
        schema.nodes.listItem!.create(null, [
          schema.nodes.paragraph!.create(null, schema.text("list")),
        ]),
      ]);
      let state = EditorState.create({
        doc: initial.type.create(
          null,
          initial.content.append(Fragment.from(list)),
        ),
        plugins: [history()],
      });
      const tr = state.tr;
      BlockMoves.moveBlock(tr, {
        from: find(tr.doc, "?a"),
        target: _asColumn({
          rowId: "row-page-0",
          columnIndex: index === 0 ? 3 : 0,
        })(tr),
      });
      expect(tr.selection).toBeInstanceOf(NodeSelection);
      expect(LayoutPages.getSelected(tr.selection)).toBe("?a");
      state = state.apply(tr);
      const removal = state.tr;
      BlockMoves.removeBlock(removal, removal.selection.from);
      expect(find(removal.doc, "?a")).toBe(-1);
      expect(find(removal.doc, "?other")).toBeGreaterThan(-1);
      expect(removal.doc.lastChild?.type.name).toBe("bulletList");
      state = state.apply(removal);
      expect(
        undo(state, (transaction) => {
          state = state.apply(transaction);
        }),
      ).toBe(true);
      expect(find(state.doc, "?a")).toBeGreaterThan(-1);
      expect(find(state.doc, "?other")).toBeGreaterThan(-1);
      expect(state.doc.lastChild?.type.name).toBe("bulletList");
    },
  );

  it("splits a block out of a column into a column of its own", () => {
    const tr = _move({
      page: [{ row: [["a", "b"], ["c"]] }],
      id: "b",
      getTarget: _asColumn({ rowId: "row-page-0", columnIndex: 2 }),
    });

    expect(_describe(tr)).toEqual([{ row: [["a"], ["c"], ["b"]] }]);
  });

  it("replaces a blank line that is all a column holds", () => {
    const tr = _move({
      page: [{ row: [[""], ["b"]] }, "c"],
      id: "c",
      getTarget: _above("blank-page-0-0-0"),
    });

    expect(_describe(tr)).toEqual([{ row: [["c"], ["b"]] }]);
  });

  it("keeps a blank line in a box when its last block leaves", () => {
    const tr = _move({
      page: ["x", { box: ["a"] }],
      id: "a",
      getTarget: _above("x"),
    });

    expect(_describe(tr)).toEqual(["a", "x", { box: [""] }]);
  });

  it("takes a box into a column and back out with rows allowed", () => {
    const tr = _begin([{ box: ["a", "b"] }, "c"]);
    BlockMoves.moveBlock(tr, {
      from: 0,
      target: _beside({ id: "c", side: "after" })(tr),
    });
    expect(_describe(tr)).toEqual([{ row: [["c"], [{ box: ["a", "b"] }]] }]);
    const box = find(tr.doc, "box-page-0");
    expect(tr.doc.nodeAt(box)!.type.name).toBe("cellContainer");

    BlockMoves.moveBlock(tr, { from: box, target: _above("c")(tr) });

    expect(_describe(tr)).toEqual([{ box: ["a", "b"] }, "c"]);
    expect(tr.doc.child(0).type.name).toBe("container");
  });

  it("puts a block beside a box with a box in it, and takes it away", () => {
    const boxes: LayoutPart = { box: ["a", { box: ["b"] }] };
    const tr = _move({
      page: [boxes, "c"],
      id: "c",
      getTarget: _beside({ id: "box-page-0", side: "before" }),
    });
    expect(_describe(tr)).toEqual([{ row: [["c"], [boxes]] }]);

    BlockMoves.removeBlock(tr, find(tr.doc, "c"));

    expect(_describe(tr)).toEqual([boxes]);
    ["box-page-0", "box-page-0-1"].forEach((id) => {
      expect(tr.doc.nodeAt(find(tr.doc, id))!.type.name).toBe("container");
    });
  });
});

describe("BlockMoves.checkMove", () => {
  it.each<CheckedMove>([
    {
      name: "the place a block is in",
      page: ["a", "b"],
      id: "a",
      getTarget: _above("b"),
      expected: "same",
    },
    {
      name: "beside itself",
      page: ["a", "b"],
      id: "a",
      getTarget: _beside({ id: "a", side: "after" }),
      expected: "same",
    },
    {
      name: "either side of its own column",
      page: [{ row: [["a"], ["b"]] }],
      id: "a",
      getTarget: _asColumn({ rowId: "row-page-0", columnIndex: 1 }),
      expected: "same",
    },
    {
      name: "a seventh column",
      page: [{ row: [["a"], ["b"], ["c"], ["d"], ["e"], ["f"]] }, "g"],
      id: "g",
      getTarget: _asColumn({ rowId: "row-page-0", columnIndex: 0 }),
      expected: "impossible",
    },
    {
      name: "a row into a column",
      page: [{ row: [["a"], ["b"]] }, { row: [["c"], ["d"]] }],
      id: "row-page-0",
      getTarget: _above("c"),
      expected: "impossible",
    },
    {
      name: "a box with a row in it into a column",
      page: [{ box: [{ row: [["a"], ["b"]] }] }, "c"],
      id: "box-page-0",
      getTarget: _beside({ id: "c", side: "after" }),
      expected: "impossible",
    },
    {
      name: "a box into itself",
      page: [{ box: ["a", "b"] }],
      id: "box-page-0",
      getTarget: _above("b"),
      expected: "impossible",
    },
    {
      name: "beside a block in a column",
      page: [{ row: [["a"], ["b"]] }, "c"],
      id: "c",
      getTarget: _beside({ id: "a", side: "after" }),
      expected: "impossible",
    },
    {
      name: "beside a block in a box on the page",
      page: [{ box: ["a"] }, "c"],
      id: "c",
      getTarget: _beside({ id: "a", side: "after" }),
      expected: "ok",
    },
    {
      name: "a block it cannot read into a column",
      page: ["?a", { row: [["b"], ["c"]] }],
      id: "?a",
      getTarget: _above("b"),
      expected: "impossible",
    },
    {
      name: "beside a block it cannot read",
      page: ["?a", "b"],
      id: "b",
      getTarget: _beside({ id: "?a", side: "after" }),
      expected: "impossible",
    },
  ])("answers $expected for $name", ({ page, id, getTarget, expected }) => {
    const tr = _begin(page);
    const from = find(tr.doc, id);

    expect(
      BlockMoves.checkMove({ doc: tr.doc, from, target: getTarget(tr) }),
    ).toBe(expected);
  });
});
