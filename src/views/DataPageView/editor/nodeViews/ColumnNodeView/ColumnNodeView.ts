import { t } from "@lingui/core/macro";
import rowCss from "@/views/DataPageView/blocks/RowBlock.module.css";
import { DataPageEditability } from "@/views/DataPageView/editor/DataPageEditability";
import { ColumnGap } from "@/views/DataPageView/editor/interactions/ColumnGap";
import css from "@/views/DataPageView/editor/nodeViews/ColumnNodeView/ColumnNodeView.module.css";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext.types";
import type { NodeViewRenderer, NodeViewRendererProps } from "@tiptap/core";

const columnGapDescribers = new WeakMap<Element, () => void>();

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

function _bindGapEvents(
  options: GapHandleOptions & { gap: HTMLElement },
): void {
  const { view, getPos, interactions, gap } = options;
  gap.addEventListener("focus", () => {
    _describeGap(options);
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
      _describeGap(options);
    }
  });
}

/** Creates the part of a column that moves the gap before it. */
function _createGap(options: GapHandleOptions): HTMLElement {
  const { view } = options;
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
  _bindGapEvents({ ...options, gap });
  return gap;
}

function _createColumnDom(options: { tileId: string; gap: HTMLElement }): {
  dom: HTMLElement;
  contentDOM: HTMLElement;
} {
  const { tileId, gap } = options;
  const dom = document.createElement("div");
  dom.className = rowCss.rowBlockColumn ?? "";
  dom.dataset.pageColumn = "";
  dom.dataset.tileId = tileId;
  const contentDOM = document.createElement("div");
  contentDOM.className = rowCss.rowBlockStack ?? "";
  contentDOM.dataset.pageColumnContent = "";
  dom.append(gap, contentDOM);
  return { dom, contentDOM };
}

function _createGapDescriber(
  options: GapHandleOptions & { gap: HTMLElement; isDestroyed: () => boolean },
): () => void {
  const { view, getPos, interactions, gap, isDestroyed } = options;
  let isQueued = false;
  return () => {
    if (isQueued) {
      return;
    }
    isQueued = true;
    queueMicrotask(() => {
      isQueued = false;
      if (!isDestroyed() && !view.isDestroyed && view.state && view.editable) {
        _describeGap({ view, getPos, interactions, gap });
      }
    });
  };
}

function _watchColumnEditability(options: {
  view: NodeViewRendererProps["view"];
  gap: HTMLElement;
  describe: () => void;
}): () => void {
  const { view, gap, describe } = options;
  return DataPageEditability.subscribe({
    view,
    onChange: (isEditable) => {
      _syncGapEditable({ gap, isEditable });
      if (isEditable) {
        describe();
      }
    },
  });
}

function _createColumnView(
  options: Pick<NodeViewRendererProps, "node" | "view" | "getPos"> &
    Pick<DataPageNodeViewContext, "interactions">,
) {
  const { node, view, getPos, interactions } = options;
  const gap = _createGap({ view, getPos, interactions });
  const { dom, contentDOM } = _createColumnDom({ tileId: node.attrs.id, gap });
  let isDestroyed = false;
  const describe = _createGapDescriber({
    view,
    getPos,
    interactions,
    gap,
    isDestroyed: () => {
      return isDestroyed;
    },
  });
  columnGapDescribers.set(dom, describe);
  describe();
  const stopWatching = _watchColumnEditability({ view, gap, describe });
  return {
    dom,
    contentDOM,
    update: (updated: typeof node) => {
      if (updated.type !== node.type) {
        return false;
      }
      dom.dataset.tileId = updated.attrs.id;
      _syncGapEditable({ gap, isEditable: view.editable });
      describe();
      return true;
    },
    stopEvent: ({ target }: Event) => {
      return target === gap;
    },
    ignoreMutation: ({ target, type }: { target: Node; type: string }) => {
      return type !== "selection" && !contentDOM.contains(target);
    },
    destroy: () => {
      isDestroyed = true;
      columnGapDescribers.delete(dom);
      stopWatching();
    },
  };
}

/**
 * Draws a column of a row and refreshes column gap descriptions when a row
 * updates.
 */
export const ColumnNodeView = {
  /**
   * Draws a column of a row, with the gap before it, which changes its width
   * against the column before. CSS hides the gap of the first column.
   */
  create: (
    context: Readonly<Pick<DataPageNodeViewContext, "interactions">>,
  ): NodeViewRenderer => {
    return ({ node, view, getPos }) => {
      return _createColumnView({
        node,
        view,
        getPos,
        interactions: context.interactions,
      });
    };
  },

  /**
   * Refreshes direct column gap descriptions after createRowNodeView updates
   * a row.
   */
  refreshRowGaps: (rowElement: Element): void => {
    [...rowElement.children].forEach((child) => {
      columnGapDescribers.get(child)?.();
    });
  },
};
