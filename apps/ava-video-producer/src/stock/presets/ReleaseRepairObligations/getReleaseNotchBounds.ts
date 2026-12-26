import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { getReleaseNotchTipXFromFontId } from "./ReleaseArtifact/getReleaseNotchTipXFromFontId";
import { RELEASE_NOTCH } from "./ReleaseArtifact/ReleaseNotchGeometry.constants";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The current origin and half-stroke of the notch beside the ordinal. */
export type ReleaseNotch = { x: number; y: number; halfStroke: number };

/** Finds the notch inset over the ordinal's painted band. */
export function getReleaseNotchBounds(
  slot: Readonly<SingleLineTextSlot>,
  notch: Readonly<ReleaseNotch>,
): StockTextRectangle {
  const { halfHeight } = RELEASE_NOTCH;
  const tipX = getReleaseNotchTipXFromFontId(slot.role.fontId);
  const paint = getStockTextPaint(slot);
  const heightFromCenter = paint
    ? Math.max(notch.y - paint.yMin, paint.yMax - notch.y)
    : halfHeight;
  const sideLength = Math.hypot(tipX, halfHeight);
  const right =
    notch.x +
    tipX -
    (notch.halfStroke * sideLength + heightFromCenter * tipX) / halfHeight;
  const left = notch.x + notch.halfStroke;
  return {
    x: left,
    y: notch.y - halfHeight,
    width: Math.max(0.01, right - left),
    height: 2 * halfHeight,
  };
}
