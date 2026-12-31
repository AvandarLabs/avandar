import { measureCanvasSurface } from "@/views/DataPageView/editor/interactions/measureCanvasSurface";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { startLayoutDrag } from "@/views/DataPageView/editor/interactions/startLayoutDrag";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { CanvasGeometry } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { EditorView } from "@tiptap/pm/view";

/** How far a press moves before it is a drag rather than a click. */
const DRAG_THRESHOLD_PX = 4;

type StartCanvasItemDragOptions = {
  view: EditorView;

  /** Where the canvas item starts. */
  position: number;

  event: PointerEvent;

  /** Resizing moves the corner at the item's end and bottom. */
  mode: "move" | "resize";

  /** Runs when the pointer is released without having moved. */
  onClick?: () => void;
};

/** Moves or resizes something on a canvas area with the pointer. */
export function startCanvasItemDrag(
  options: Readonly<StartCanvasItemDragOptions>,
): void {
  const { view, position, event, mode, onClick } = options;
  if (view.isDestroyed || !view.editable) {
    return;
  }
  const surface = measureCanvasSurface({ view, position });
  selectDataPageBlock(view, position);
  const direction = PageMeasure.getPageDirection(view);
  const box = CanvasItems.getBox(view.state.doc.nodeAt(position)!);
  const isMove = mode === "move";
  const getBox = isMove
    ? CanvasGeometry.getMovedBox
    : CanvasGeometry.getResizedBox;
  const corner = direction === "ltr" ? "nwse-resize" : "nesw-resize";
  const dragCursor = isMove ? "grabbing" : corner;
  let hasMoved = false;
  // A stacked item is followed too, to tell a click from anything else.
  startLayoutDrag({
    view,
    event,
    cursor: surface ? dragCursor : "default",
    getChanges: ({ delta }) => {
      hasMoved ||= Math.hypot(delta.x, delta.y) >= DRAG_THRESHOLD_PX;
      return hasMoved && surface
        ? [{ position, attributes: getBox({ box, delta, surface, direction }) }]
        : [];
    },
    onEnd: ({ isAbandoned }) => {
      if (!hasMoved && !isAbandoned) {
        onClick?.();
      }
    },
  });
}
