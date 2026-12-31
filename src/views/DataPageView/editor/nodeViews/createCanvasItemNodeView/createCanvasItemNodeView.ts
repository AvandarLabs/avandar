import canvasCss from "@/views/DataPageView/blocks/CanvasBlock.module.css";
import { startCanvasItemDrag } from "@/views/DataPageView/editor/interactions/startCanvasItemDrag";
import css from "@/views/DataPageView/editor/nodeViews/createCanvasItemNodeView/createCanvasItemNodeView.module.css";
import { createDragHandle } from "@/views/DataPageView/editor/nodeViews/createDragHandle";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import type { NodeViewRenderer, NodeViewRendererProps } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

function _showItem(options: { dom: HTMLElement; item: ProseMirrorNode }): void {
  const { dom, item } = options;
  // A divider is a line in the text, not something to fill the item with.
  const isLoneDrawing =
    item.childCount === 1 &&
    item.child(0).isAtom &&
    item.child(0).type.name !== "horizontalRule";
  dom.dataset.tileId = item.attrs.id;
  dom.toggleAttribute("data-lone-drawing", isLoneDrawing);
}

/** Creates a handle that moves the item or changes its size. */
function _createHandle(
  options: Pick<NodeViewRendererProps, "view" | "getPos"> & {
    className: string | undefined;
    mode: "move" | "resize";
  },
): HTMLElement {
  const { view, getPos, className, mode } = options;
  return createDragHandle({
    className,
    onPress: (event) => {
      // A line that the plus has open goes first, because it shifts positions.
      AddLine.close({ view });
      const position = getPos();
      if (position !== undefined) {
        startCanvasItemDrag({ view, position, event, mode });
      }
    },
  });
}

/**
 * Draws one item of a canvas area. Its edge moves it, its corner changes its
 * size, and its text is written in place.
 */
export function createCanvasItemNodeView(): NodeViewRenderer {
  return ({ node, view, getPos }) => {
    const dom = document.createElement("div");
    dom.className = `${canvasCss.canvasItem} ${css.canvasItem}`;
    dom.dataset.pageCanvasItem = "";
    const contentDOM = document.createElement("div");
    contentDOM.className = canvasCss.content ?? "";
    dom.append(
      _createHandle({
        view,
        getPos,
        className: css.canvasItemEdge,
        mode: "move",
      }),
      contentDOM,
      _createHandle({
        view,
        getPos,
        className: css.canvasItemCorner,
        mode: "resize",
      }),
    );
    _showItem({ dom, item: node });
    return {
      dom,
      contentDOM,
      ...createSelectionMark(dom),
      update: (updated) => {
        if (updated.type !== node.type) {
          return false;
        }
        _showItem({ dom, item: updated });
        return true;
      },
      stopEvent: ({ target }) => {
        return target !== dom && !contentDOM.contains(target as Node);
      },
      ignoreMutation: ({ target, type }) => {
        return type !== "selection" && !contentDOM.contains(target);
      },
    };
  };
}
