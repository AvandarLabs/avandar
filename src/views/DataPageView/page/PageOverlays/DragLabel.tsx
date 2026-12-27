import css from "@/views/DataPageView/page/PageOverlays/PageOverlays.module.css";
import type { BlockDragPreview } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import type { CSSProperties, ReactNode } from "react";

type Props = { drag: BlockDragPreview };

/** How much room the label needs between the pointer and the window's edge. */
const ROOM_BELOW_PX = 56;

/** On which side of the pointer the line is that shows where a block lands. */
function _getLineSide({
  line,
  pointer,
}: BlockDragPreview): "left" | "right" | "above" | "below" | undefined {
  if (!line) {
    return undefined;
  }
  return line.width > line.height
    ? line.top > pointer.y
      ? "below"
      : "above"
    : line.left > pointer.x
      ? "right"
      : "left";
}

/**
 * Says what is being dragged, beside the pointer. The block itself may have
 * scrolled out of sight. Screen readers skip it, because it only helps
 * someone who is dragging with a mouse.
 */
export function DragLabel({ drag }: Props): ReactNode {
  const { pointer, label } = drag;
  const { icon: Icon, text } = label;
  const lineSide = _getLineSide(drag);
  const isAbove =
    lineSide === "below" || pointer.y > window.innerHeight - ROOM_BELOW_PX;
  return (
    <div
      data-drag-label=""
      data-is-above={isAbove ? "" : undefined}
      data-line-side={lineSide}
      aria-hidden
      className={css.pageOverlaysDragLabel}
      style={
        {
          "--pointer-x": `${pointer.x}px`,
          "--pointer-y": `${pointer.y}px`,
        } as CSSProperties
      }
    >
      <Icon size={14} />
      <span dir="auto">{text}</span>
    </div>
  );
}
