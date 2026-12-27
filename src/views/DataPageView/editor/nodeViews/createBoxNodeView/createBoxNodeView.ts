import { t } from "@lingui/core/macro";
import { closeHistory } from "@tiptap/pm/history";
import boxCss from "@/views/DataPageView/blocks/ContainerBlock.module.css";
import rowCss from "@/views/DataPageView/blocks/RowBlock.module.css";
import css from "@/views/DataPageView/editor/nodeViews/createBoxNodeView/createBoxNodeView.module.css";
import { createSelectionMark } from "@/views/DataPageView/editor/nodeViews/createSelectionMark";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { NodeViewRenderer, NodeViewRendererProps } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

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
  title.addEventListener("change", () => {
    const position = getPos();
    if (position !== undefined) {
      const attributes = { title: title.value.trim() || null };
      view.dispatch(
        closeHistory(
          setBlockAttributes(view.state.tr, { position, attributes }),
        ),
      );
    }
  });
  return title;
}

function _showBox(options: {
  dom: HTMLElement;
  title: HTMLInputElement;
  node: ProseMirrorNode;
}): void {
  const { dom, title, node } = options;
  const { id, surface, maxWidth } = node.attrs;
  dom.dataset.tileId = id;
  dom.dataset.surface = surface;
  dom.dataset.maxWidth = maxWidth ?? "";
  title.hidden = node.attrs.title === null;
  title.value = node.attrs.title ?? "";
}

/** Draws a box around other blocks, such as a callout. */
export function createBoxNodeView(): NodeViewRenderer {
  return ({ node, view, getPos }) => {
    const dom = document.createElement("div");
    dom.className = boxCss.box ?? "";
    dom.dataset.pageBox = "";
    const title = _createTitle({ view, getPos });
    const contentDOM = document.createElement("div");
    contentDOM.className = rowCss.stack ?? "";
    dom.append(title, contentDOM);
    _showBox({ dom, title, node });
    return {
      dom,
      contentDOM,
      ...createSelectionMark(dom),
      update: (updated) => {
        if (updated.type !== node.type) {
          return false;
        }
        _showBox({ dom, title, node: updated });
        return true;
      },
      stopEvent: ({ target }) => {
        return target === title;
      },
      ignoreMutation: ({ target, type }) => {
        return type !== "selection" && !contentDOM.contains(target);
      },
    };
  };
}
