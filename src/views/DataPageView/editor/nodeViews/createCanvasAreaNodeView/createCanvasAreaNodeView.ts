import { t } from "@lingui/core/macro";
import canvasCss from "@/views/DataPageView/blocks/CanvasBlock.module.css";
import { DataPageEditability } from "@/views/DataPageView/editor/DataPageEditability";
import { CanvasAreaBar } from "@/views/DataPageView/editor/nodeViews/CanvasAreaBar";
import css from "@/views/DataPageView/editor/nodeViews/createCanvasAreaNodeView/createCanvasAreaNodeView.module.css";
import { createHeightHandle } from "@/views/DataPageView/editor/nodeViews/createHeightHandle/createHeightHandle";
import { createNodeViewPart } from "@/views/DataPageView/editor/nodeViews/createNodeViewPart";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext.types";
import type { NodeViewRenderer, NodeViewRendererProps } from "@tiptap/core";
import type { EditorView } from "@tiptap/pm/view";

type NodeViewPart = ReturnType<typeof createNodeViewPart>;

/** The buttons that add something. Escape goes back to the area. */
function _createBar(
  options: Pick<NodeViewRendererProps, "editor" | "view" | "getPos">,
): NodeViewPart {
  const { editor, view, getPos } = options;
  const bar = createNodeViewPart({
    editor,
    component: CanvasAreaBar,
    props: { view, getAreaPosition: getPos },
  });
  bar.element.className = css.canvasAreaBar ?? "";
  bar.element.dataset.canvasBar = "";
  bar.element.addEventListener("keydown", (event) => {
    const position = getPos();
    if (event.key === "Escape" && position !== undefined) {
      event.preventDefault();
      selectDataPageBlock(view, position);
    }
  });
  bar.setIsShown(view.editable);
  bar.element.hidden = !view.editable;
  return bar;
}

/** The buttons and the handle of an area, there only while it can be edited. */
function _createControls(
  options: Pick<NodeViewRendererProps, "editor" | "view" | "getPos"> &
    Pick<DataPageNodeViewContext, "interactions">,
): { elements: readonly HTMLElement[]; destroy: () => void } {
  const { view } = options;
  const bar = _createBar(options);
  const heightHandle = createHeightHandle(options);
  const stopWatching = DataPageEditability.subscribe({
    view,
    onChange: (isEditable) => {
      heightHandle.hidden = !isEditable;
      bar.setIsShown(isEditable);
      bar.element.hidden = !isEditable;
    },
  });
  return {
    elements: [bar.element, heightHandle],
    destroy: () => {
      stopWatching();
      bar.destroy();
    },
  };
}

/**
 * Closes an open add menu. When the selection it goes back to is inside an
 * item, the whole area is selected instead, so that nothing typed or deleted
 * changes only that item.
 */
function _closeAddMenu(
  options: Pick<NodeViewRendererProps, "view" | "getPos">,
): void {
  const { view, getPos } = options;
  const position = AddLine.close({ view }) && getPos();
  if (position === undefined) {
    return;
  }
  const area = view.state.doc.nodeAt(position);
  const { from } = view.state.selection;
  if (area && position < from && from < position + area.nodeSize) {
    selectDataPageBlock(view, position);
  }
}

/** What an area without anything on it says, while it can be edited. */
function _createHint(options: { view: EditorView; itemCount: number }): {
  element: HTMLElement;
  setItemCount: (itemCount: number) => void;
  destroy: () => void;
} {
  const { view } = options;
  let { itemCount } = options;
  const element = document.createElement("div");
  element.className = css.canvasAreaHint ?? "";
  element.contentEditable = "false";
  element.dataset.canvasHint = "";
  element.textContent = t`Put text and data anywhere in this area, even on top of each other.`;
  const show = () => {
    element.hidden = itemCount > 0 || !view.editable;
  };
  show();
  return {
    element,
    destroy: DataPageEditability.subscribe({ view, onChange: show }),
    setItemCount: (count) => {
      itemCount = count;
      show();
    },
  };
}

/**
 * Draws a canvas area, with buttons that add to it and a handle that changes
 * its height. Its items are inside it.
 */
export function createCanvasAreaNodeView(
  context: Readonly<Pick<DataPageNodeViewContext, "interactions">>,
): NodeViewRenderer {
  return ({ node, editor, view, getPos }) => {
    const dom = document.createElement("div");
    dom.className = `${canvasCss.canvas} ${css.canvasArea}`;
    dom.dataset.pageCanvas = "";
    dom.dataset.tileId = node.attrs.id;
    const contentDOM = document.createElement("div");
    contentDOM.className = canvasCss.items ?? "";
    const hint = _createHint({ view, itemCount: node.childCount });
    const controls = _createControls({ editor, view, getPos, ...context });
    dom.append(contentDOM, hint.element, ...controls.elements);
    // The area's empty space, which in a stacked area is also between items.
    const emptySpace = new Set<EventTarget | null>([dom, contentDOM]);
    dom.addEventListener("mousedown", (event) => {
      if (emptySpace.has(event.target)) {
        event.preventDefault();
        _closeAddMenu({ view, getPos });
      }
    });
    return {
      dom,
      contentDOM,
      ...createSelectionMark(dom),
      update: (updated) => {
        dom.dataset.tileId = updated.attrs.id;
        hint.setItemCount(updated.childCount);
        return updated.type === node.type;
      },
      stopEvent: ({ target, type }) => {
        // A press on the area's empty space leaves the selection as it was, so
        // that no cursor lands in an item and nothing typed goes into it.
        if (type === "mousedown" && emptySpace.has(target)) {
          return true;
        }
        return target !== dom && !contentDOM.contains(target as Node);
      },
      ignoreMutation: ({ target, type }) => {
        return type !== "selection" && !contentDOM.contains(target);
      },
      destroy: () => {
        hint.destroy();
        controls.destroy();
      },
    };
  };
}
