import { t } from "@lingui/core/macro";
import canvasCss from "@/views/DataPageView/blocks/CanvasBlock.module.css";
import { DataPageEditability } from "@/views/DataPageView/editor/DataPageEditability";
import { CanvasAreaBar } from "@/views/DataPageView/editor/nodeViews/CanvasAreaBar";
import css from "@/views/DataPageView/editor/nodeViews/createCanvasAreaNodeView/createCanvasAreaNodeView.module.css";
import { createHeightHandle } from "@/views/DataPageView/editor/nodeViews/createHeightHandle/createHeightHandle";
import { createNodeViewPart } from "@/views/DataPageView/editor/nodeViews/createNodeViewPart";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext.types";
import type { NodeViewRenderer, NodeViewRendererProps } from "@tiptap/core";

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

/** What an area without anything on it says. */
function _createHint(): HTMLElement {
  const hint = document.createElement("div");
  hint.className = css.canvasAreaHint ?? "";
  hint.contentEditable = "false";
  hint.textContent = t`Put text and data anywhere in this area, even on top of each other.`;
  return hint;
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
    const hint = _createHint();
    hint.hidden = node.childCount > 0;
    const { interactions } = context;
    const controls = _createControls({ editor, view, getPos, interactions });
    dom.append(contentDOM, hint, ...controls.elements);
    return {
      dom,
      contentDOM,
      ...createSelectionMark(dom),
      update: (updated) => {
        dom.dataset.tileId = updated.attrs.id;
        hint.hidden = updated.childCount > 0;
        return updated.type === node.type;
      },
      stopEvent: ({ target }) => {
        return target !== dom && !contentDOM.contains(target as Node);
      },
      ignoreMutation: ({ target, type }) => {
        return type !== "selection" && !contentDOM.contains(target);
      },
      destroy: controls.destroy,
    };
  };
}
