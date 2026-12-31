import { describe, expect, it } from "vitest";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

const AREA: DataPageDocument.CanvasBlock = {
  type: "canvas",
  id: "area",
  height: 420,
  spaceAbove: 24,
  wide: true,
  items: [
    {
      id: "behind",
      x: 0,
      y: 12,
      width: 1200,
      height: 400,
      blocks: [{ type: "gadget", id: "map", kind: "map", settings: { a: 1 } }],
    },
    {
      id: "in-front",
      x: 333,
      y: 40,
      width: 417,
      height: 90,
      blocks: [
        {
          type: "container",
          id: "box",
          surface: "info",
          blocks: [{ type: "paragraph", id: "words", content: [] }],
        },
        { type: "divider", id: "line" },
      ],
    },
  ],
};

describe("CanvasBlockAdapter", () => {
  it("gives an area back exactly as it was, items in their order", () => {
    const node = DataPageEditorAdapter.toEditorBlock(AREA, "page");

    expect(node.type).toBe("canvasArea");
    expect(DataPageEditorAdapter.fromEditorBlock(node)).toEqual(AREA);
  });

  it("keeps an area with nothing on it", () => {
    const empty: DataPageDocument.CanvasBlock = {
      type: "canvas",
      id: "area",
      height: 380,
      items: [],
    };
    const node = DataPageEditorAdapter.toEditorBlock(empty, "page");

    expect(DataPageEditorAdapter.fromEditorBlock(node)).toEqual(empty);
  });
});
