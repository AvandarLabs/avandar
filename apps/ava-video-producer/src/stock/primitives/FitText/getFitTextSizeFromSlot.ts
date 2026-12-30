import { FIT_TEXT_SIZES, type FitTextSize } from "./wrapTextToLines";

/**
 * Validates that a declared text slot uses a fixed `FitTextSize` and returns
 * that narrowed size.
 *
 * Use it when passing checked slot geometry into `FitText`, `LabelSlots`, or
 * `getFittedStockTextLayout`, for example in preset label renderers.
 */
export function getFitTextSizeFromSlot(
  slot: Readonly<{ fontSize: number; item?: string; slotId?: string }>,
): FitTextSize {
  const matchedSize = FIT_TEXT_SIZES.find((candidate) => {
    return candidate === slot.fontSize;
  });
  if (matchedSize === undefined) {
    const label =
      slot.item && slot.slotId ? `${slot.item}/${slot.slotId}` : "text slot";
    throw new Error(`Unsupported FitText size ${slot.fontSize} for ${label}`);
  }
  return matchedSize;
}
