import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageEditability } from "@/views/DataPageView/editor/DataPageEditability";
import { startHeightDrag } from "@/views/DataPageView/editor/interactions/startHeightDrag";
import { createDragHandle } from "@/views/DataPageView/editor/nodeViews/createDragHandle";
import css from "@/views/DataPageView/editor/nodeViews/createGadgetNodeView/createGadgetNodeView.module.css";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext.types";
import type { NodeViewRenderer } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView, NodeView } from "@tiptap/pm/view";

function _getBlock(node: ProseMirrorNode): DataPageDocument.GadgetBlock {
  return DataPageEditorAdapter.fromEditorBlock(
    node.toJSON(),
  ) as DataPageDocument.GadgetBlock;
}

type GadgetNodeViewProps = Parameters<NodeViewRenderer>[0];

type GadgetElements = {
  dom: HTMLElement;
  heightHandle: HTMLElement;

  /** Holds the gadget's live widget. */
  slot: HTMLElement;
};

function _createHeightHandle(
  options: Pick<GadgetNodeViewProps, "view" | "getPos"> &
    Pick<DataPageNodeViewContext, "interactions">,
): HTMLElement {
  const { view, getPos, interactions } = options;
  const heightHandle = createDragHandle({
    className: css.gadgetHeightHandle,
    onPress: (event) => {
      if (!view.editable) {
        return;
      }
      const position = getPos();
      if (position !== undefined) {
        interactions.closeMenu();
        startHeightDrag({ view, position, event });
      }
    },
  });
  heightHandle.hidden = !view.editable;
  return heightHandle;
}

/**
 * Builds the frame around a gadget, with a handle at the bottom that changes
 * its height. Pressing its border selects the block, and so does Escape inside
 * the gadget.
 */
function _createElements(
  options: Pick<GadgetNodeViewProps, "view" | "getPos"> &
    Pick<DataPageNodeViewContext, "interactions">,
): GadgetElements {
  const { view, getPos } = options;
  const onSelect = () => {
    const position = getPos();
    if (position !== undefined) {
      selectDataPageBlock(view, position);
    }
  };
  const dom = document.createElement("div");
  dom.className = css.gadget ?? "";
  dom.contentEditable = "false";
  const border = document.createElement("div");
  border.className = css.gadgetBorder ?? "";
  border.setAttribute("aria-hidden", "true");
  border.addEventListener("mousedown", (event) => {
    // Without this the browser moves the caret into the text beside it.
    event.preventDefault();
    onSelect();
  });
  const slot = document.createElement("div");
  slot.className = css.gadgetSlot ?? "";
  slot.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      onSelect();
    }
  });
  const heightHandle = _createHeightHandle(options);
  dom.append(border, slot, heightHandle);
  return { dom, slot, heightHandle };
}

function _applyGadgetDomMetadata(options: {
  dom: HTMLElement;
  block: DataPageDocument.GadgetBlock;
}): void {
  const { dom, block } = options;
  dom.dataset.tileId = block.id;
  dom.dataset.pageGadget = block.kind;
  // `LayoutStyles` draws a height that someone has set.
  const { defaultHeight } = GadgetViews.get(block.kind) ?? {};
  if (defaultHeight !== undefined) {
    dom.style.setProperty("--usual-height", `${defaultHeight}px`);
  }
}

/**
 * Whether cutting, copying or pasting is about the page, not about something
 * inside the gadget. While the whole gadget is selected, Safari sends these
 * events to an element inside it, although the selection is around it.
 */
function _isForPage(options: {
  event: Event;
  dom: HTMLElement;
  view: EditorView;
}): boolean {
  const { event, dom, view } = options;
  const anchorNode = document.getSelection()?.anchorNode ?? null;
  return (
    ["cut", "copy", "paste"].includes(event.type) &&
    view.hasFocus() &&
    !dom.contains(anchorNode)
  );
}

/**
 * Draws a gadget block. The block itself only has a border. Its chart or map
 * lives in an element the registry keeps for as long as the block exists, so
 * moving the block carries the live gadget along. Clicks and keys inside the
 * gadget never reach the page's text.
 */
function _createNodeView(
  options: Pick<GadgetNodeViewProps, "node" | "view" | "getPos"> &
    Pick<DataPageNodeViewContext, "widgetHosts" | "interactions">,
): NodeView {
  const { node, view, getPos, widgetHosts, interactions } = options;
  const { dom, slot, heightHandle } = _createElements({
    view,
    getPos,
    interactions,
  });
  const stopWatching = DataPageEditability.subscribe({
    view,
    onChange: (isEditable) => {
      heightHandle.hidden = !isEditable;
    },
  });
  const block = _getBlock(node);
  const { id } = block;
  _applyGadgetDomMetadata({ dom, block });
  widgetHosts.attach({ block, parent: slot });
  return {
    dom,
    update: (updated) => {
      if (updated.type !== node.type || updated.attrs.id !== id) {
        return false;
      }
      heightHandle.hidden = !view.editable;
      widgetHosts.update(_getBlock(updated));
      return true;
    },
    ...createSelectionMark(dom),
    stopEvent: (event) => {
      return event.target !== dom && !_isForPage({ event, dom, view });
    },
    ignoreMutation: () => {
      return true;
    },
    destroy: () => {
      stopWatching();
      widgetHosts.detach({ id, parent: slot });
    },
  };
}

/** How the editor draws gadgets. `createDataPageNodeViews` installs it. */
export function createGadgetNodeView(
  context: Readonly<
    Pick<DataPageNodeViewContext, "widgetHosts" | "interactions">
  >,
): NodeViewRenderer {
  const { widgetHosts, interactions } = context;
  return ({ node, view, getPos }) => {
    return _createNodeView({ node, view, getPos, widgetHosts, interactions });
  };
}
