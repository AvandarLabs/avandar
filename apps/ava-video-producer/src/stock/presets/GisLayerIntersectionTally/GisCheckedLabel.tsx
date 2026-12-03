import { FitText } from "../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  color?: string;
  localOrigin?: Readonly<{ x: number; y: number }>;
};

function _toLocalSlot(
  slot: WrappedTextSlot,
  localOrigin?: Readonly<{ x: number; y: number }>,
): WrappedTextSlot {
  if (!localOrigin) {
    return slot;
  }
  const shiftX = slot.x - localOrigin.x;
  const shiftY = slot.y - localOrigin.y;
  const bounds = slot.availableBounds;
  return {
    ...slot,
    x: localOrigin.x,
    y: localOrigin.y,
    availableBounds: bounds
      ? {
          x: bounds.x - shiftX,
          y: bounds.y - shiftY,
          width: bounds.width,
          height: bounds.height,
        }
      : undefined,
  };
}

/** Paints one checked `gis-layer-intersection-tally` label via `FitText`. */
export function GisCheckedLabel({
  slotId,
  color,
  localOrigin,
}: Readonly<Props>): ReactNode {
  const slot = _toLocalSlot(useStockWrappedTextSlot(slotId), localOrigin);
  return (
    <FitText
      slotContext={slot}
      text={slot.text}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      fontSize={getFitTextSizeFromSlot(slot)}
      maxLines={slot.maxLines}
      anchor={slot.anchor}
      color={color}
      breakLongWords={slot.breakLongWords}
      normalizeWhitespace={slot.normalizeWhitespace}
    />
  );
}
