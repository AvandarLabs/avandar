import type { TextSlot } from "./stockTextLayout.types";

/**
 * The message for text refused because a motion curve that moves it can
 * leave the 0 to 1 range. It names the curve so the author knows which
 * setting to change. Returns undefined for every other slot, including a
 * motion-curve slot that does not say which curve it checks.
 */
export function buildMotionCurveMessageFromSlot(
  slot: TextSlot,
): string | undefined {
  if (
    slot.unsupportedGeometry !== "scale-arrive" ||
    slot.unsupportedGeometryField === undefined
  ) {
    return undefined;
  }
  return `Motion curve ${slot.unsupportedGeometryField} can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.`;
}
