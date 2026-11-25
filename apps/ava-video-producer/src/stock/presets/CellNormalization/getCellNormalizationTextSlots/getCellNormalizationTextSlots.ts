import { getCellThemeMetrics } from "../CellNormalizationTextGeometry";
import { getCellHeadingSlots } from "./getCellHeadingSlots";
import { getCellRowSlots } from "./getCellRowSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../CellNormalization.schema";

/**
 * Declares every painted text slot for `cell-normalization` using pure
 * authored heading, row-box, rail, bracket, and cross-fade tracking geometry.
 *
 * Called by `cellNormalizationContract` for Node preflight and by
 * `CellNormalization` for checked SVG drawing.
 */
export function getCellNormalizationTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): TextSlot[] {
  const metrics = getCellThemeMetrics(theme);
  return [
    ...getCellHeadingSlots(input, theme, metrics),
    ...getCellRowSlots(input, theme, metrics),
  ].map((slot) => {
    if (!slot.availableBounds) {
      return slot;
    }
    return {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        width: Math.max(0.01, slot.availableBounds.width),
        height: Math.max(0.01, slot.availableBounds.height),
      },
    };
  });
}
