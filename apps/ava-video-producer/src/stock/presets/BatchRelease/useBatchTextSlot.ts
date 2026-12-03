import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { CheckedWrappedTextSlotContext } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * Translates an intrinsic BatchRelease slot to its travelling frame origin for
 * `BatchHeadings`, `BatchHeading`, `BatchMembers`, `BatchItemLabel`, and
 * `BatchReleaseCaption`.
 */
export function useBatchTextSlot(
  id: string,
  x = 0,
  y = 0,
): CheckedWrappedTextSlotContext {
  const slot = useStockWrappedTextSlot(id);
  return {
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
}
