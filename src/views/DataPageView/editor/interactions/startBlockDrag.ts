import { closeHistory } from "@tiptap/pm/history";
import { getBlockLabel } from "@/views/DataPageView/editor/getBlockLabel/getBlockLabel";
import {
  getPageDirection,
  measureNode,
  measurePage,
} from "@/views/DataPageView/editor/interactions/measurePage";
import { scrollNearEdges } from "@/views/DataPageView/editor/interactions/scrollNearEdges";
import { trackPointer } from "@/views/DataPageView/editor/interactions/trackPointer";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { findDropTarget } from "@/views/DataPageView/layout/findDropTarget/findDropTarget";
import type { BlockLabel } from "@/views/DataPageView/editor/getBlockLabel/getBlockLabel";
import type {
  BlockDropTarget,
  BoxRect,
} from "@/views/DataPageView/layout/PageGeometry.types";
import type { EditorView } from "@tiptap/pm/view";

/** What is being dragged and where it would land, in viewport pixels. */
export type BlockDragPreview = {
  source: BoxRect;
  pointer: { x: number; y: number };

  /** Names the block, which may have scrolled out of sight. */
  label: BlockLabel;

  /** The line to draw where it lands, if letting go would move it. */
  line: BoxRect | undefined;
};

type StartBlockDragOptions = {
  view: EditorView;

  /** Where the dragged block starts. */
  position: number;
  event: PointerEvent;

  /** Runs instead when the pointer is released without moving. */
  onClick: () => void;
  onPreview: (preview: BlockDragPreview | undefined) => void;
};

type Point = { x: number; y: number };

/** How far a press moves before it is a drag rather than a click. */
const DRAG_THRESHOLD_PX = 4;

type FoundDrop = {
  target: BlockDropTarget | undefined;
  preview: Omit<BlockDragPreview, "label">;
};

function _findDrop(options: {
  view: EditorView;
  position: number;
  pointer: Point;
}): FoundDrop {
  const { view, position, pointer } = options;
  const drop = findDropTarget({
    page: measurePage(view),
    pointer,
    direction: getPageDirection(view),
    checkMove: (target) => {
      const { doc } = view.state;
      return BlockMoves.checkMove({ doc, from: position, target });
    },
  });
  const source = measureNode({ view, position });
  return {
    target: drop?.target,
    preview: { source, pointer, line: drop?.indicator },
  };
}

function _dropBlock(options: {
  view: EditorView;
  position: number;
  target: BlockDropTarget;
}): void {
  const { view, position, target } = options;
  if (view.isDestroyed || !view.editable) {
    return;
  }
  const { tr } = view.state;
  if (BlockMoves.moveBlock(tr, { from: position, target })) {
    view.dispatch(closeHistory(tr));
  }
  view.focus();
}

function _hasMoved(options: { event: PointerEvent; pointer: Point }): boolean {
  const { event, pointer } = options;
  const distance = Math.hypot(
    pointer.x - event.clientX,
    pointer.y - event.clientY,
  );
  return distance >= DRAG_THRESHOLD_PX;
}

/**
 * Moves a block with the pointer. The page scrolls when the pointer is near
 * its top or bottom. Dropping the block is one undo step, and Escape leaves it
 * where it was.
 */
export function startBlockDrag(options: Readonly<StartBlockDragOptions>): void {
  const { view, position, event, onClick, onPreview } = options;
  if (view.isDestroyed || !view.editable) {
    return;
  }
  const startDoc = view.state.doc;
  const isStale = () => {
    return view.isDestroyed || !view.editable || view.state.doc !== startDoc;
  };
  let pointer = { x: event.clientX, y: event.clientY };
  let target: BlockDropTarget | undefined;
  let stopScrolling: (() => void) | undefined;
  const label = getBlockLabel(view.state.doc.nodeAt(position)!);
  const refresh = () => {
    if (isStale()) {
      cancel();
      return;
    }
    const drop = _findDrop({ view, position, pointer });
    target = drop.target;
    onPreview({ ...drop.preview, label });
  };
  const cancel = trackPointer({
    event,
    cursor: "grabbing",
    onMove: ({ clientX, clientY }) => {
      if (isStale()) {
        cancel();
        return;
      }
      pointer = { x: clientX, y: clientY };
      if (!stopScrolling && !_hasMoved({ event, pointer })) {
        return;
      }
      stopScrolling ??= scrollNearEdges({
        element: view.dom,
        getPointerY: () => {
          return pointer.y;
        },
        onScroll: refresh,
      });
      refresh();
    },
    onEnd: ({ isCanceled }) => {
      onPreview(undefined);
      stopScrolling?.();
      if (isCanceled || isStale()) {
        return;
      }
      if (!stopScrolling) {
        onClick();
      }
      if (stopScrolling && target) {
        _dropBlock({ view, position, target });
      }
    },
  });
}
