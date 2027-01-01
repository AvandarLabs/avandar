// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { createCanvasItemNodeView } from "@/views/DataPageView/editor/nodeViews/createCanvasItemNodeView/createCanvasItemNodeView";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";

let editor: Editor | undefined;

afterEach(() => {
  editor?.destroy();
});

it("counts one gadget, not a divider, as a drawing on its own", () => {
  editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes({
      canvasItem: createCanvasItemNodeView(),
    }),
    content: LayoutPages.make([{ canvas: [["#a"], ["b"]] }]).toJSON(),
  });
  const { doc, tr, schema } = editor.state;
  const line = LayoutPages.find(doc, "b");

  editor.view.dispatch(
    tr.replaceWith(
      line,
      line + doc.nodeAt(line)!.nodeSize,
      schema.nodes.horizontalRule!.create(),
    ),
  );

  const loneDrawings = [
    ...editor.view.dom.querySelectorAll<HTMLElement>("[data-lone-drawing]"),
  ].map((item) => {
    return item.dataset.tileId;
  });
  expect(loneDrawings).toEqual(["item-page-0-0"]);
});
