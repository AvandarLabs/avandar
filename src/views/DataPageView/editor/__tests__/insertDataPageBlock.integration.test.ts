import { propEq } from "@avandar/utils";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";

/** Adds what the add menu calls `itemId` at the block with an id. */
function _add(options: {
  parts: readonly LayoutPart[];
  at: string;
  itemId: string;
}) {
  const { parts, at, itemId } = options;
  const { tr } = EditorState.create({ doc: LayoutPages.make(parts) });
  const item = InsertItems.all.find(propEq("id", itemId));
  const position = insertDataPageBlock(tr, {
    block: item!.makeBlock(),
    position: LayoutPages.find(tr.doc, at),
  });
  return { tr, position };
}

describe("insertDataPageBlock", () => {
  it("puts a ready-made row below the row it was asked for in", () => {
    const { tr } = _add({
      parts: [{ row: [["a"], ["b"]] }, "c"],
      at: "b",
      itemId: "twoColumns",
    });

    expect(LayoutPages.describe(tr.doc)).toEqual([
      { row: [["a"], ["b"]] },
      { row: [[""], [""]] },
      "c",
    ]);
  });

  it("puts the caret in the first spot of a ready-made row", () => {
    const { tr } = _add({ parts: ["a"], at: "a", itemId: "twoThirds" });

    expect(tr.selection.empty).toBe(true);
    expect(tr.selection.$from.node(2).attrs.width).toBe(800);
  });

  it("puts the caret in a blank line instead of adding another", () => {
    const { tr } = _add({
      parts: [{ row: [["a"], [""]] }],
      at: "blank-page-0-1-0",
      itemId: "text",
    });

    expect(tr.docChanged).toBe(false);
    expect(tr.selection.empty).toBe(true);
    expect(tr.selection.$from.parent.attrs.id).toBe("blank-page-0-1-0");
  });

  it("puts a canvas area below the one it was asked for in", () => {
    const { tr, position } = _add({
      parts: [{ canvas: [["a"]] }, "b"],
      at: "a",
      itemId: "canvas",
    });

    expect(LayoutPages.describe(tr.doc)).toEqual([
      { canvas: [["a"]] },
      { canvas: [] },
      "b",
    ]);
    // It has no line for the caret, so it is selected as a whole.
    expect(tr.selection.from).toBe(position);
    expect(tr.selection.empty).toBe(false);
  });

  it("makes an item as large as the first thing that takes room in it", () => {
    const box = { x: 1000, y: 300, width: 200, height: 48 };
    const doc = LayoutPages.make([
      { canvas: [[""], ["b"]], boxes: [box, box] },
    ]);
    const { tr } = EditorState.create({ doc });

    insertDataPageBlock(tr, {
      block: { type: "gadget", id: "new", kind: "sample", settings: {} },
      position: 3,
    });

    const [item, other] = tr.doc.firstChild!.children;
    // It stays inside the area, which is 400 pixels high.
    expect(CanvasItems.getBox(item!)).toEqual({
      x: 720,
      y: 200,
      width: 480,
      height: 200,
    });
    expect(CanvasItems.getBox(other!)).toEqual(box);
  });
});
