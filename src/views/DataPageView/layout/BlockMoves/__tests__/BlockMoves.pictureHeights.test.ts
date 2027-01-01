/** Checks how moving a gadget beside a picture affects its layout. */
import { EditorState } from "@tiptap/pm/state";
import { expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { SizedGadgets } from "@/views/DataPageView/layout/fixtures/SizedGadgets";

it("does not use a tall picture's pixel height as a gadget height", () => {
  SizedGadgets.mockKinds();
  const page = DataPageDocument.makeEmpty();
  page.blocks = [
    {
      type: "image",
      id: "picture",
      picture: { url: "https://example.org/picture.png" },
      alt: "",
      width: 1500,
      height: 2000,
    },
    { type: "gadget", id: "#chart", kind: "chart", settings: {}, height: 360 },
  ];
  const state = EditorState.create({ doc: LayoutPages.open(page) });
  const { tr } = state;
  BlockMoves.moveBlock(tr, {
    from: LayoutPages.find(tr.doc, "#chart"),
    target: {
      type: "besideBlock",
      position: LayoutPages.find(tr.doc, "picture"),
      side: "after",
    },
  });
  expect(LayoutPages.describe(tr.doc)).toEqual([
    { row: [["picture"], ["#chart"]] },
  ]);
  expect(SizedGadgets.getHeights(tr.doc)).toEqual({ "#chart": 360 });
  vi.restoreAllMocks();
});
