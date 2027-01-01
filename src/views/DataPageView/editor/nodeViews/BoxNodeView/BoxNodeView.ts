import { t } from "@lingui/core/macro";
import { closeHistory } from "@tiptap/pm/history";
import boxCss from "@/views/DataPageView/blocks/ContainerBlock.module.css";
import rowCss from "@/views/DataPageView/blocks/RowBlock.module.css";
import { DataPageEditability } from "@/views/DataPageView/editor/DataPageEditability";
import css from "@/views/DataPageView/editor/nodeViews/BoxNodeView/BoxNodeView.module.css";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { NodeViewRenderer, NodeViewRendererProps } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

const titleCommitters = new WeakMap<Element, () => void>();

/**
 * Creates the field for a box's title. A box only has one if it arrived with
 * one, and clearing it takes the title away.
 */
function _createTitle(
  options: Pick<NodeViewRendererProps, "view" | "getPos">,
): HTMLInputElement {
  const { view, getPos } = options;
  const title = document.createElement("input");
  title.className = css.boxTitle ?? "";
  title.contentEditable = "false";
  title.setAttribute("aria-label", t`Title of the box`);
  const onCommit = () => {
    if (view.isDestroyed || !view.editable) {
      return;
    }
    const position = getPos();
    if (position === undefined) {
      return;
    }
    const current = view.state.doc.nodeAt(position)?.attrs.title ?? null;
    const nextTitle = title.value.trim() || null;
    if (nextTitle === current) {
      return;
    }
    view.dispatch(
      closeHistory(
        setBlockAttributes(view.state.tr, {
          position,
          attributes: { title: nextTitle },
        }),
      ),
    );
  };
  titleCommitters.set(title, onCommit);
  title.addEventListener("change", onCommit);
  return title;
}

function _showBox(options: {
  dom: HTMLElement;
  title: HTMLInputElement;
  node: ProseMirrorNode;
  isEditable: boolean;
}): void {
  const { dom, title, node, isEditable } = options;
  const { id, surface, maxWidth } = node.attrs;
  dom.dataset.tileId = id;
  dom.dataset.surface = surface;
  dom.dataset.maxWidth = maxWidth ?? "";
  title.hidden = node.attrs.title === null;
  title.readOnly = !isEditable;
  title.value = node.attrs.title ?? "";
}

function _commitFocusedBoxTitle(view: EditorView): void {
  if (view.isDestroyed || !view.editable) {
    return;
  }
  const active = view.dom.ownerDocument.activeElement;
  if (!active || !view.dom.contains(active)) {
    return;
  }
  const commit = titleCommitters.get(active);
  if (!commit) {
    return;
  }
  commit();
  if (active instanceof HTMLElement) {
    active.blur();
  }
}

function _createBoxNodeView(): NodeViewRenderer {
  return ({ node, view, getPos }) => {
    const dom = document.createElement("div");
    dom.className = boxCss.containerBlock ?? "";
    dom.dataset.pageBox = "";
    const title = _createTitle({ view, getPos });
    const contentDOM = document.createElement("div");
    contentDOM.className = rowCss.rowBlockStack ?? "";
    dom.append(title, contentDOM);
    _showBox({ dom, title, node, isEditable: view.editable });
    const stopWatching = DataPageEditability.subscribe({
      view,
      onChange: (isEditable) => {
        title.readOnly = !isEditable;
      },
    });
    return {
      dom,
      contentDOM,
      ...createSelectionMark(dom),
      update: (updated) => {
        if (updated.type !== node.type) {
          return false;
        }
        _showBox({ dom, title, node: updated, isEditable: view.editable });
        return true;
      },
      stopEvent: ({ target }) => {
        return target === title;
      },
      ignoreMutation: ({ target, type }) => {
        return type !== "selection" && !contentDOM.contains(target);
      },
      destroy: stopWatching,
    };
  };
}

/** Draws a box around other blocks and commits focused box titles on drag. */
export const BoxNodeView = {
  /** Draws a box around other blocks, such as a callout. */
  create: _createBoxNodeView,

  /** Saves and blurs a focused box title before a drag or resize starts. */
  commitFocusedTitle: _commitFocusedBoxTitle,
};
