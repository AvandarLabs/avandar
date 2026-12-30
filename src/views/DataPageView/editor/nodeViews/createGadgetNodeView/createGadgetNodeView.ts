import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import css from "@/views/DataPageView/editor/nodeViews/createGadgetNodeView/createGadgetNodeView.module.css";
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

function _setHeight(options: {
  dom: HTMLElement;
  block: DataPageDocument.GadgetBlock;
}): void {
  const { dom, block } = options;
  const height = block.height ?? GadgetViews.get(block.kind)?.defaultHeight;
  dom.style.setProperty("--block-height", height ? `${height}px` : "auto");
}

type GadgetElements = {
  dom: HTMLElement;

  /** Holds the gadget's live widget. */
  slot: HTMLElement;
};

/**
 * Builds the frame around a gadget. Pressing its border selects the block, and
 * so does Escape inside the gadget.
 */
function _createElements(onSelect: () => void): GadgetElements {
  const dom = document.createElement("div");
  dom.className = css.gadget ?? "";
  dom.dataset.pageGadget = "";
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
  dom.append(border, slot);
  return { dom, slot };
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

type GadgetNodeViewProps = Parameters<NodeViewRenderer>[0];

/**
 * Draws a gadget block. The block itself only has a border. Its chart or map
 * lives in an element the registry keeps for as long as the block exists, so
 * moving the block carries the live gadget along. Clicks and keys inside the
 * gadget never reach the page's text.
 */
function _createNodeView(
  options: Pick<GadgetNodeViewProps, "node" | "view" | "getPos"> &
    DataPageNodeViewContext,
): NodeView {
  const { node, view, getPos, widgetHosts } = options;
  const { dom, slot } = _createElements(() => {
    const position = getPos();
    if (position !== undefined) {
      selectDataPageBlock(view, position);
    }
  });
  const block = _getBlock(node);
  const { id } = block;
  dom.dataset.tileId = id;
  _setHeight({ dom, block });
  widgetHosts.attach({ block, parent: slot });
  return {
    dom,
    update: (updated) => {
      if (updated.type !== node.type || updated.attrs.id !== id) {
        return false;
      }
      const updatedBlock = _getBlock(updated);
      _setHeight({ dom, block: updatedBlock });
      widgetHosts.update(updatedBlock);
      return true;
    },
    // The editor's own version also makes the block draggable by the browser,
    // which would take over dragging inside a map.
    selectNode: () => {
      dom.classList.add("ProseMirror-selectednode");
    },
    deselectNode: () => {
      dom.classList.remove("ProseMirror-selectednode");
    },
    stopEvent: (event) => {
      return event.target !== dom && !_isForPage({ event, dom, view });
    },
    ignoreMutation: () => {
      return true;
    },
    destroy: () => {
      widgetHosts.detach({ id, parent: slot });
    },
  };
}

/** How the editor draws gadgets. `createDataPageNodeViews` installs it. */
export function createGadgetNodeView(
  context: Readonly<DataPageNodeViewContext>,
): NodeViewRenderer {
  const { widgetHosts } = context;
  return ({ node, view, getPos }) => {
    return _createNodeView({ node, view, getPos, widgetHosts });
  };
}
