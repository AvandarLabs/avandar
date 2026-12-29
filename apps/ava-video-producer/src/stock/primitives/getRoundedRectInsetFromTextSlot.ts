import { getStockTextPaint } from "./stockTextSlots";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

type RoundedRectInsetOptions = {
  slot: TextSlot;
  width: number;
  height: number;
  radius: number;
  stroke: number;
  top?: number;
};

/**
 * Computes the horizontal inset needed for a text slot's stroke-expanded paint
 * box to clear an enclosing rounded rectangle's elliptical corners, rounded
 * outward to the 1/64 px grid.
 *
 * Use it wherever a stock preset places wrapped or single-line text inside a
 * rounded box, such as a cell frame, card, or focus outline.
 */
export function getRoundedRectInsetFromTextSlot(
  options: Readonly<RoundedRectInsetOptions>,
): number {
  const { slot, width, height, radius, stroke, top = 0 } = options;
  const paint = getStockTextPaint(slot);
  const radiusX = Math.min(radius, width / 2);
  const radiusY = Math.min(radius, height / 2);
  const minimum = paint ? paint.yMin - top - stroke : 0;
  const maximum = paint ? paint.yMax - top + stroke : height;
  const distance = paint
    ? Math.min(
        radiusY,
        Math.max(0, radiusY - minimum, radiusY - (height - maximum)),
      )
    : 0;
  return radiusY > 0
    ? Math.ceil(radiusX * (1 - Math.sqrt(1 - (distance / radiusY) ** 2)) * 64) /
        64
    : 0;
}
