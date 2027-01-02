// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { EditorState, NodeSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { BlockSizes } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { Json } from "$/types/database.types";
import type { CanvasItemBox } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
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

    expect(CanvasItems.restack({ tr, position, side: "front" })).toBe(true);
    expect(LayoutPages.describe(tr.doc)).toEqual([
      { canvas: [["b"], ["#c"], ["a"]] },
    ]);
    expect(LayoutPages.getSelected(tr.selection)).toBe("item-page-0-0");
  });

  it("changes nothing for an item that touches no other", () => {
    const tr = _open([CANVAS]);
    const position = LayoutPages.find(tr.doc, "item-page-0-1");

    expect(CanvasItems.restack({ tr, position, side: "back" })).toBe(false);
    expect(tr.docChanged).toBe(false);
  });
});

describe("CanvasItems.restack", () => {
  it("sends the top of three overlapping items behind one only", () => {
    const tr = _open([
      { canvas: [["a"], ["b"], ["c"]], boxes: [BOTTOM, BOTTOM, BOTTOM] },
    ]);
    const position = LayoutPages.find(tr.doc, "item-page-0-2");

    const isChanged = CanvasItems.restack({ tr, position, side: "back" });

    expect(isChanged).toBe(true);
    expect(LayoutPages.describe(tr.doc)).toEqual([
      { canvas: [["a"], ["c"], ["b"]] },
    ]);
  });
});

describe("CanvasItems.makeRoomFor", () => {
  function _makeRoom(options: {
    blocks: LayoutPart[];
    box: CanvasItemBox;
  }): CanvasItemBox {
    const tr = _open([{ canvas: [options.blocks], boxes: [options.box] }]);
    const id = String(options.blocks[0]);

    CanvasItems.makeRoomFor({ tr, position: LayoutPages.find(tr.doc, id) });

    return CanvasItems.getBox(tr.doc.firstChild!.firstChild!);
  }

  it("makes the item of a lone gadget as large as the gadget needs", () => {
    const box = { x: 0, y: 0, width: 200, height: 120 };

    expect(_makeRoom({ blocks: ["#a"], box })).toEqual({
      x: 0,
      y: 0,
      width: 480,
      height: 200,
    });
  });

  it("moves the item back from the edge when it has to", () => {
    const box = { x: 1000, y: 280, width: 200, height: 120 };

    expect(_makeRoom({ blocks: ["#a"], box })).toEqual({
      x: 720,
      y: 200,
      width: 480,
      height: 200,
    });
  });

  it("leaves an item with two blocks as it is", () => {
    const box = { x: 0, y: 0, width: 200, height: 120 };

    expect(_makeRoom({ blocks: ["#a", "b"], box })).toEqual(box);
  });
});

describe("CanvasItems.makeCopy", () => {
  function _copy(boxes: CanvasItemBox[]): CanvasItemBox {
    const blocks = boxes.map((_, index) => {
      return [`${index}`];
    });
    const area = _open([{ canvas: blocks, boxes }]).doc.firstChild!;
    return CanvasItems.getBox(
      CanvasItems.makeCopy({ item: area.firstChild!, area }),
    );
  }

  it.each([
    { x: 720, y: 280, width: 480, height: 120 },
    { x: 720, y: 0, width: 480, height: 400 },
    { x: 0, y: 300, width: 1200, height: 100 },
  ])("shows a copy of an item in a corner, at $x, $y", (box) => {
    const copy = _copy([box]);

    expect([copy.x, copy.y]).not.toEqual([box.x, box.y]);
    expect(copy).toEqual({
      x: Math.max(0, Math.min(copy.x, 1200 - box.width)),
      y: Math.max(0, Math.min(copy.y, 400 - box.height)),
      width: box.width,
      height: box.height,
    });
  });

  it("finds room for a copy when less than a step is left", () => {
    const boxes = [10, 0].map((y) => {
      return { x: 0, y, width: 1200, height: 390 };
    });

    const copy = _copy(boxes);

    expect([0, 10]).not.toContain(copy.y);
  });

  it("lays a copy of an item that fills its area on top of it", () => {
    const box = { x: 0, y: 0, width: 1200, height: 400 };

    expect(_copy([box])).toEqual(box);
  });
});

describe("CanvasItems.takeOut", () => {
  it("leaves a box it took off selected once upkeep has run", () => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), DataPageUpkeep],
      content: LayoutPages.make([
        { canvas: [[{ box: ["a"] }], ["b"]] },
        "z",
      ]).toJSON(),
    });
    const { tr, doc } = editor.state;

    CanvasItems.takeOut({
      tr,
      position: LayoutPages.find(doc, "item-page-0-0"),
    });
    editor.view.dispatch(tr);

    const { selection } = editor.state;
    expect(selection).toBeInstanceOf(NodeSelection);
    expect((selection as NodeSelection).node.type.name).toBe("container");
    expect(LayoutPages.getSelected(selection)).toEqual({ box: ["a"] });
    editor.destroy();
  });

  it("keeps an item whose content could not be saved outside it", () => {
    const columns = ["left", "right"].map((id) => {
      return { id, width: 600, blocks: [{ type: "divider", id: `${id}-a` }] };
    });
    const doc = LayoutPages.open({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "canvas",
          id: "area",
          height: 400,
          items: [
            {
              ...BOTTOM,
              id: "item",
              blocks: [
                {
                  type: "unknown",
                  raw: { type: "row", id: "stored", columns } as Json,
                },
              ],
            },
          ],
        },
      ],
    });
    const { tr } = EditorState.create({ doc });

    const isTaken = CanvasItems.takeOut({
      tr,
      position: LayoutPages.find(tr.doc, "item"),
    });

    expect(isTaken).toBe(false);
    expect(tr.docChanged).toBe(false);
  });

  it("puts what an item held below the area, as tall as it was", () => {
    const tr = _open([CANVAS, "z"]);

    CanvasItems.takeOut({
      tr,
      position: LayoutPages.find(tr.doc, "item-page-0-2"),
    });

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

  const text = { x: 24, y: 24, width: 480, height: 120 };
  const leftMap = { x: 24, y: 0, width: 480, height: 380 };
  const rightMap = { ...leftMap, x: 528 };

  it.each([
    {
      case: "beside a text, cut to the area",
      areaHeight: 380,
      boxes: [text],
      expected: rightMap,
    },
    {
      case: "beside a map, cut to the area",
      areaHeight: 380,
      boxes: [leftMap],
      expected: rightMap,
    },
    {
      case: "in the cascade, between two maps",
      areaHeight: 380,
      boxes: [leftMap, rightMap],
      expected: { x: 120, y: 0, width: 480, height: 380 },
    },
    {
      case: "beside a text, whole, in a taller area",
      areaHeight: 600,
      boxes: [text],
      expected: { x: 528, y: 24, width: 480, height: 420 },
    },
  ])("puts a tall box $case", ({ areaHeight, boxes, expected }) => {
    const blocks = boxes.map((_, index) => {
      return [`${index}`];
    });
    const { type, attrs, content } = _open([
      { canvas: blocks, boxes },
    ]).doc.child(0);
    const area = type.create({ ...attrs, height: areaHeight }, content);
    const size = { width: 480, height: 420 };

    expect(CanvasItems.findFreeBox({ area, size })).toEqual(expected);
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

it("gives a new picture a 480 by 320 canvas item", () => {
  const tr = _open([{ canvas: [] }]);
  const picture = tr.doc.type.schema.nodes.image!.create();
  CanvasItems.add({ tr, areaPosition: 0, node: picture });
  expect(CanvasItems.getBox(tr.doc.firstChild!.firstChild!)).toMatchObject({
    width: 480,
    height: 320,
  });
});

it("keeps an explicit picture box even when it overlaps", () => {
  const tr = _open([
    { canvas: [["a"]], boxes: [{ x: 0, y: 0, width: 1200, height: 400 }] },
  ]);
  const picture = tr.doc.type.schema.nodes.image!.create();
  const box = { x: 24, y: 24, width: 480, height: 320 };
  CanvasItems.add({ tr, areaPosition: 0, node: picture, box });
  expect(tr.doc.firstChild!.attrs.height).toBe(400);
  expect(CanvasItems.getBox(tr.doc.firstChild!.lastChild!)).toEqual(box);
});

it("keeps the canvas height when a non-picture item has no free room", () => {
  const tr = _open([
    { canvas: [["a"]], boxes: [{ x: 0, y: 0, width: 1200, height: 400 }] },
  ]);
  const paragraph = tr.doc.type.schema.nodes.paragraph!.create();
  CanvasItems.add({ tr, areaPosition: 0, node: paragraph });
  expect(tr.doc.firstChild!.attrs.height).toBe(400);
});
