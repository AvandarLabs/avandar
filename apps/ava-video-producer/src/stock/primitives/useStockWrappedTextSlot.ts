import { useContext } from "react";
import { getStockTextSlot } from "./stockTextSlots";
import { StockTextSlotsContext } from "./StockTextSlotsContext";
import type { CheckedWrappedTextSlotContext } from "../contracts/stockTextLayout/stockTextLayout.types";
/** Returns checked fixed-size geometry for a wrapped stock label consumer. */
export function useStockWrappedTextSlot(
  id: string,
): CheckedWrappedTextSlotContext {
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const slot = getStockTextSlot(slots, id);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped stock slot ${id}`);
  }
  return { ...slot, checked: true };
}
