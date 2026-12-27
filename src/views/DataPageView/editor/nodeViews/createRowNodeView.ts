import rowCss from "@/views/DataPageView/blocks/RowBlock.module.css";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import type { NodeViewRenderer } from "@tiptap/core";

/** Draws a row. Its columns are inside it, side by side. */
export function createRowNodeView(): NodeViewRenderer {
  return ({ node }) => {
    const dom = document.createElement("div");
    dom.className = rowCss.row ?? "";
    dom.dataset.pageRow = "";
    dom.dataset.tileId = node.attrs.id;
    return {
      dom,
      contentDOM: dom,
      ...createSelectionMark(dom),
      update: (updated) => {
        dom.dataset.tileId = updated.attrs.id;
        return updated.type === node.type;
      },
    };
  };
}
