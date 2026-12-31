import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { BlockSizes } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";

const BOTTOM = { x: 0, y: 0, width: 600, height: 200 };
const MIDDLE = { x: 900, y: 0, width: 300, height: 100 };
const TOP = { x: 300, y: 100, width: 600, height: 200 };

/** "a" and "c" overlap. "b" lies between them in order and touches neither. */
const CANVAS: LayoutPart = {
  canvas: [["a"], ["b"], ["#c"]],
  boxes: [BOTTOM, MIDDLE, TOP],
};

function _open(parts: readonly LayoutPart[]) {
  return EditorState.create({ doc: LayoutPages.make(parts) }).tr;
}

describe("CanvasItems.restack", () => {
  it("goes past the next item it touches, so every step shows", () => {
    const tr = _open([CANVAS]);
    const position = LayoutPages.find(tr.doc, "item-page-0-0");

    expect(CanvasItems.restack(tr, { position, side: "front" })).toBe(true);
    expect(LayoutPages.describe(tr.doc)).toEqual([
      { canvas: [["b"], ["#c"], ["a"]] },
    ]);
    expect(LayoutPages.getSelected(tr.selection)).toBe("item-page-0-0");
  });

  it("changes nothing for an item that touches no other", () => {
    const tr = _open([CANVAS]);
    const position = LayoutPages.find(tr.doc, "item-page-0-1");

    expect(CanvasItems.restack(tr, { position, side: "back" })).toBe(false);
    expect(tr.docChanged).toBe(false);
  });
});

describe("CanvasItems.takeOut", () => {
  it("puts what an item held below the area, as tall as it was", () => {
    const tr = _open([CANVAS, "z"]);

    CanvasItems.takeOut(tr, LayoutPages.find(tr.doc, "item-page-0-2"));

    expect(LayoutPages.describe(tr.doc)).toEqual([
      { canvas: [["a"], ["b"]] },
      "#c",
      "z",
    ]);
    const gadget = tr.doc.nodeAt(LayoutPages.find(tr.doc, "#c"))!;
    expect(gadget.attrs.height).toBe(TOP.height);
    expect(LayoutPages.getSelected(tr.selection)).toBe("#c");
  });
});

describe("CanvasItems.findFreeBox", () => {
  it("finds a place that covers nothing, and cascades when it is full", () => {
    const size = { width: 480, height: 80 };
    const free = _open([CANVAS]).doc.child(0);
    const wall = { x: 0, y: 0, width: 1200, height: 400 };
    const full = _open([{ canvas: [["a"]], boxes: [wall] }]).doc.child(0);

    expect(CanvasItems.findFreeBox({ area: free, size })).toEqual({
      x: 24,
      y: 304,
      ...size,
    });
    expect(CanvasItems.findFreeBox({ area: full, size })).toEqual({
      x: 72,
      y: 52,
      ...size,
    });
  });
});

describe("BlockMoves on a canvas area", () => {
  it("takes the item away with the last block in it", () => {
    const tr = _open([{ canvas: [["a"], ["b"]] }]);

    BlockMoves.removeBlock(tr, LayoutPages.find(tr.doc, "a"));

    expect(LayoutPages.describe(tr.doc)).toEqual([{ canvas: [["b"]] }]);
  });

  it("lays a copy beside the original, inside the area", () => {
    const corner = { x: 700, y: 300, width: 500, height: 90 };
    const tr = _open([{ canvas: [["a"]], boxes: [corner] }]);

    BlockMoves.duplicateBlock(tr, LayoutPages.find(tr.doc, "item-page-0-0"));

    const copy = tr.doc.child(0).child(1);
    expect(CanvasItems.getBox(copy)).toEqual({ ...corner, x: 700, y: 310 });
  });
});

describe("BlockSizes on a canvas area", () => {
  it("keeps an area as tall as what lies on it", () => {
    const { doc } = _open([CANVAS]);

    const [change] = BlockSizes.getHeightChanges(doc, {
      position: 0,
      height: 20,
    });

    expect(change?.attributes.height).toBe(TOP.y + TOP.height);
  });

  it("moves an item back from the edge while it grows", () => {
    const { doc } = _open([CANVAS]);
    const position = LayoutPages.find(doc, "item-page-0-1");

    expect(BlockSizes.getStepChanges(doc, { position, step: "wider" })).toEqual(
      [{ position, attributes: { x: 850, y: 0, width: 350, height: 100 } }],
    );
  });

  it.each(["narrower", "shorter"] as const)(
    "never makes a very small item larger when it is made %s",
    (step) => {
      const { doc } = _open([
        { canvas: [["a"]], boxes: [{ x: 0, y: 0, width: 80, height: 20 }] },
      ]);
      const position = LayoutPages.find(doc, "item-page-0-0");

      expect(BlockSizes.getStepChanges(doc, { position, step })).toEqual([]);
    },
  );
});
