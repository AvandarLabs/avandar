import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { CheckedWrappedTextSlotContext } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * Translates a checked `PdfGridReconstruction` wrapped slot to its moving
 * column origin for `ReconstructionColumnHeader`.
 */
export function usePdfGridWrappedSlot(
  slotId: string,
  offsetX = 0,
): CheckedWrappedTextSlotContext {
  const slot = useStockWrappedTextSlot(slotId);
  return {
    ...slot,
    x: slot.x + offsetX,
    availableBounds: slot.availableBounds
      ? { ...slot.availableBounds, x: slot.availableBounds.x + offsetX }
      : undefined,
  };
}
