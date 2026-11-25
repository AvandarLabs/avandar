import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  y: number;
};

/**
 * Paints the moving shared-action label inside `ReadinessResult` by shifting
 * its checked upstream slot geometry to the current frame pose.
 */
export function ReadinessResultLabel({
  text,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const baseSlot = useStockWrappedTextSlot("sharedAction");
  const deltaX = x - baseSlot.x;
  const deltaY = y - baseSlot.y;
  const shiftedSlot = {
    ...baseSlot,
    x,
    y,
    availableBounds: baseSlot.availableBounds
      ? {
          ...baseSlot.availableBounds,
          x: baseSlot.availableBounds.x + deltaX,
          y: baseSlot.availableBounds.y + deltaY,
        }
      : undefined,
  };
  return (
    <FitText
      slotContext={shiftedSlot}
      text={text}
      x={x}
      y={y}
      width={204}
      fontSize={12}
      maxLines={3}
      breakLongWords
      normalizeWhitespace
    />
  );
}
