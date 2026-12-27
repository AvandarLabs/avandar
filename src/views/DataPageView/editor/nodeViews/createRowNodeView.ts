import rowCss from "@/views/DataPageView/blocks/RowBlock.module.css";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import { MAX_ROW_COLUMNS } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { NodeViewRenderer } from "@tiptap/core";

/** Gives the editor layout the gap count and identity of a row. */
function _setRowAttributes(dom: HTMLElement, node: ProseMirrorNode): void {
  dom.dataset.tileId = node.attrs.id;
  dom.toggleAttribute("data-page-dense-row", node.childCount > MAX_ROW_COLUMNS);
  dom.style.setProperty("--column-gap-count", String(node.childCount - 1));
}

/** Draws a row. Its columns are inside it, side by side. */
export function createRowNodeView(): NodeViewRenderer {
  return ({ node }) => {
    const dom = document.createElement("div");
    dom.className = rowCss.row ?? "";
    dom.dataset.pageRow = "";
    _setRowAttributes(dom, node);
    return {
      dom,
      contentDOM: dom,
      ...createSelectionMark(dom),
      update: (updated) => {
        if (updated.type !== node.type) {
          return false;
        }
        _setRowAttributes(dom, updated);
        return true;
      },
    };
  };
}
