import { createContext, useContext } from "react";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import type {
  TextSlot,
  CheckedWrappedTextSlotContext,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
/**
 * Intrinsic labels supplied by ArgumentTextSlots to the bridge's text
 * children.
 */
export const ArgumentTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/**
 * Checked authored geometry for PremiseHeading, PremiseStrip and deck labels.
 */
export function useArgumentTextSlot(id: string): CheckedWrappedTextSlotContext {
  const slots = useContext(ArgumentTextSlotsContext);
  if (!slots) {
    throw new Error("Missing argument text slots provider");
  }
  const slot = getStockTextSlot(slots, id);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped argument slot ${id}`);
  }
  return { ...slot, checked: true };
}
