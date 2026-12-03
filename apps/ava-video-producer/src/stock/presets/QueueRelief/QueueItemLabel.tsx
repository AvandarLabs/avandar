import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { QueueGeometry } from "./QueueGeometry";
import type { ReactNode } from "react";

type Props = { index: number; x: number; y: number };
/** Draws QueueItem's enabled label at a translated intrinsic baseline. */
export function QueueItemLabel({ index, x, y }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`items.${index}.label`);
  const geometry = QueueGeometry.itemLabel;
  const pose = {
    ...slot,
    x: slot.x + x,
    y: slot.y + y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + x,
          y: slot.availableBounds.y + y,
        }
      : undefined,
  };
  return (
    <FitText
      slotContext={pose}
      text={slot.text}
      {...geometry}
      x={pose.x}
      y={pose.y}
      breakLongWords
      normalizeWhitespace
    />
  );
}
