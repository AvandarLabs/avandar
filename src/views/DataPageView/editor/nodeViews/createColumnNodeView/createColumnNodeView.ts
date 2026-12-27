import { t } from "@lingui/core/macro";
import rowCss from "@/views/DataPageView/blocks/RowBlock.module.css";
import { DataPageEditability } from "@/views/DataPageView/editor/DataPageEditability";
import { ColumnGap } from "@/views/DataPageView/editor/interactions/ColumnGap";
import css from "@/views/DataPageView/editor/nodeViews/createColumnNodeView/createColumnNodeView.module.css";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext.types";
import type { NodeViewRenderer, NodeViewRendererProps } from "@tiptap/core";

type GapHandleOptions = Pick<NodeViewRendererProps, "view" | "getPos"> &
  Pick<DataPageNodeViewContext, "interactions">;

function _syncGapEditable(options: {
  gap: HTMLElement;
  isEditable: boolean;
}): void {
  const { gap, isEditable } = options;
  gap.hidden = !isEditable;
  gap.tabIndex = isEditable ? 0 : -1;
}

/** Tells assistive technology where the gap is. */
function _describeGap(options: GapHandleOptions & { gap: HTMLElement }): void {
  const { view, getPos, gap } = options;
  const columnPosition = getPos();
  if (
    columnPosition !== undefined &&
    view.state.doc.resolve(columnPosition).index() > 0
  ) {
    const { percent, text } = ColumnGap.describe({ view, columnPosition });
    gap.setAttribute("aria-valuenow", String(percent));
    gap.setAttribute("aria-valuetext", text);
  }
}

/** Creates the part of a column that moves the gap before it. */
function _createGap(options: GapHandleOptions): HTMLElement {
  const { view, getPos, interactions } = options;
  const gap = document.createElement("div");
  gap.className = css.columnGap ?? "";
  gap.contentEditable = "false";
  _syncGapEditable({ gap, isEditable: view.editable });
  gap.setAttribute("role", "separator");
  gap.setAttribute("aria-orientation", "vertical");
  gap.setAttribute(
    "aria-label",
    t`Column width. Arrow keys go to the next stop, and Shift with an arrow key moves 1%.`,
  );
  gap.addEventListener("focus", () => {
    _describeGap({ ...options, gap });
  });
  gap.addEventListener("pointerdown", (event) => {
    if (!view.editable) {
      return;
    }
    const columnPosition = getPos();
    if (event.button === 0 && columnPosition !== undefined) {
      interactions.closeMenu();
      ColumnGap.startDrag({ view, interactions, columnPosition, gap, event });
    }
  });
  gap.addEventListener("keydown", (event) => {
    if (!view.editable) {
      return;
    }
    const columnPosition = getPos();
    if (columnPosition === undefined) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      const rowPosition = view.state.doc.resolve(columnPosition).before();
      selectDataPageBlock(view, rowPosition);
      return;
    }
    if (ColumnGap.moveByKey({ view, columnPosition, event })) {
      event.preventDefault();
      _describeGap({ ...options, gap });
    }
  });
  return gap;
}

/**
 * Draws a column of a row, with the gap before it, which changes its width
 * against the column before. CSS hides the gap of the first column.
 */
export function createColumnNodeView(
  context: Readonly<Pick<DataPageNodeViewContext, "interactions">>,
): NodeViewRenderer {
  return ({ node, view, getPos }) => {
    const dom = document.createElement("div");
    dom.className = rowCss.column ?? "";
    dom.dataset.pageColumn = "";
    dom.dataset.tileId = node.attrs.id;
    const contentDOM = document.createElement("div");
    contentDOM.className = rowCss.stack ?? "";
    contentDOM.dataset.pageColumnContent = "";
    const gap = _createGap({
      view,
      getPos,
      interactions: context.interactions,
    });
    dom.append(gap, contentDOM);
    let isDestroyed = false;
    const describe = () => {
      queueMicrotask(() => {
        if (!isDestroyed && !view.isDestroyed && view.state && view.editable) {
          _describeGap({ view, getPos, interactions: context.interactions, gap });
        }
      });
    };
    describe();
    const stopWatching = DataPageEditability.subscribe({
      view,
      onChange: (isEditable) => {
        _syncGapEditable({ gap, isEditable });
        if (isEditable) {
          describe();
        }
      },
    });
    return {
      dom,
      contentDOM,
      update: (updated) => {
        if (updated.type !== node.type) {
          return false;
        }
        dom.dataset.tileId = updated.attrs.id;
        _syncGapEditable({ gap, isEditable: view.editable });
        describe();
        return true;
      },
      stopEvent: ({ target }) => {
        return target === gap;
      },
      ignoreMutation: ({ target, type }) => {
        return type !== "selection" && !contentDOM.contains(target);
      },
      destroy: () => {
        isDestroyed = true;
        stopWatching();
      },
    };
  };
}
