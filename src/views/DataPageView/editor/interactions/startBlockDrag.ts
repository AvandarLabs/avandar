import { closeHistory } from "@tiptap/pm/history";
import { getBlockLabel } from "@/views/DataPageView/editor/getBlockLabel/getBlockLabel";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { scrollNearEdges } from "@/views/DataPageView/editor/interactions/scrollNearEdges";
import { trackPointer } from "@/views/DataPageView/editor/interactions/trackPointer";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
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

  /** What to draw where it lands, if letting go would move it. */
  line: BoxRect | undefined;

  /** Whether `line` is a place on a canvas area instead of a line. */
  isOnCanvas: boolean;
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
    page: PageMeasure.measurePage(view),
    pointer,
    itemSize: CanvasItems.getNewSize(view.state.doc.nodeAt(position)!),
    direction: PageMeasure.getPageDirection(view),
    checkMove: (target) => {
      const { doc } = view.state;
      return BlockMoves.checkMove({ doc, from: position, target });
    },
  });
  const source = PageMeasure.measureNode({ view, position });
  return {
    target: drop?.target,
    preview: {
      source,
      pointer,
      line: drop?.indicator,
      isOnCanvas: drop?.target.type === "canvas",
    },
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

type FinishBlockDragOptions = {
  view: EditorView;
  position: number;
  target: BlockDropTarget | undefined;
  didDrag: boolean;
  isCanceled: boolean;
  isStale: boolean;
  onClick: () => void;
};

function _finishBlockDrag(options: FinishBlockDragOptions): void {
  const { view, position, target, didDrag, isCanceled, isStale, onClick } =
    options;
  if (isCanceled || isStale) {
    return;
  }
  if (!didDrag) {
    onClick();
  }
  if (didDrag && target) {
    _dropBlock({ view, position, target });
  }
}

type TrackBlockDragOptions = StartBlockDragOptions & {
  isStale: () => boolean;
};

type DragSession = {
  pointer: Point;
  target: BlockDropTarget | undefined;
  stopScrolling: (() => void) | undefined;
  cancel: () => void;
};

function _onDragMove(options: {
  drag: TrackBlockDragOptions;
  session: DragSession;
  refresh: () => void;
  moveEvent: PointerEvent;
}): void {
  const { drag, session, refresh, moveEvent } = options;
  if (drag.isStale()) {
    session.cancel();
    return;
  }
  session.pointer = { x: moveEvent.clientX, y: moveEvent.clientY };
  if (
    !session.stopScrolling &&
    !_hasMoved({ event: drag.event, pointer: session.pointer })
  ) {
    return;
  }
  session.stopScrolling ??= scrollNearEdges({
    element: drag.view.dom,
    getPointerY: () => {
      return session.pointer.y;
    },
    onScroll: refresh,
  });
  refresh();
}

function _trackBlockDrag(options: TrackBlockDragOptions): void {
  const { view, position, event, onClick, onPreview, isStale } = options;
  const session: DragSession = {
    pointer: { x: event.clientX, y: event.clientY },
    target: undefined,
    stopScrolling: undefined,
    cancel: () => {},
  };
  const label = getBlockLabel(view.state.doc.nodeAt(position)!);
  const refresh = () => {
    if (isStale()) {
      session.cancel();
      return;
    }
    const drop = _findDrop({ view, position, pointer: session.pointer });
    session.target = drop.target;
    onPreview({ ...drop.preview, label });
  };
  session.cancel = trackPointer({
    event,
    cursor: "grabbing",
    onMove: (moveEvent) => {
      _onDragMove({ drag: options, session, refresh, moveEvent });
    },
    onEnd: (isCanceled) => {
      onPreview(undefined);
      session.stopScrolling?.();
      _finishBlockDrag({
        view,
        position,
        target: session.target,
        didDrag: Boolean(session.stopScrolling),
        isCanceled,
        isStale: isStale(),
        onClick,
      });
    },
  });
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
  _trackBlockDrag({
    view,
    position,
    event,
    onClick,
    onPreview,
    isStale: () => {
      return view.isDestroyed || !view.editable || view.state.doc !== startDoc;
    },
  });
}
