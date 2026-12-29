import rowCss from "@/views/DataPageView/blocks/RowBlock.module.css";
import { refreshRowColumnGaps } from "@/views/DataPageView/editor/nodeViews/createColumnNodeView/createColumnNodeView";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import type { NodeViewRenderer } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** Gives the editor layout the gap count and identity of a row. */
function _setRowAttributes(options: {
  dom: HTMLElement;
  node: ProseMirrorNode;
}): void {
  const { dom, node } = options;
  dom.dataset.tileId = node.attrs.id;
  dom.style.setProperty("--column-gap-count", String(node.childCount - 1));
}

/** Draws a row. Its columns are inside it, side by side. */
export function createRowNodeView(): NodeViewRenderer {
  return ({ node }) => {
    const dom = document.createElement("div");
    dom.className = rowCss.row ?? "";
    dom.dataset.pageRow = "";
    _setRowAttributes({ dom, node });
    return {
      dom,
      contentDOM: dom,
      ...createSelectionMark(dom),
      update: (updated) => {
        if (updated.type !== node.type) {
          return false;
        }
        _setRowAttributes({ dom, node: updated });
        refreshRowColumnGaps(dom);
        return true;
      },
    };
  };
}
