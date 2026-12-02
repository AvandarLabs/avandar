import { useContext } from "react";
import { useTextFitCollector } from "../textFit/TextFitCollectorContext";
import { getStockTextSlot } from "./stockTextSlots";
import { StockTextSlotsContext } from "./StockTextSlotsContext";
import type { CheckedWrappedTextSlotContext } from "../contracts/stockTextLayout/stockTextLayout.types";
/** Returns checked fixed-size geometry for a wrapped stock label consumer. */
export function useStockWrappedTextSlot(
  id: string,
): CheckedWrappedTextSlotContext {
  const slots = useContext(StockTextSlotsContext);
  const collector = useTextFitCollector();
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const slot = getStockTextSlot(slots, id);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped stock slot ${id}`);
  }
  // A producer already cleared these bounds of the shapes around them.
  collector?.report(slot, { clearsObstacles: false });
  return { ...slot, checked: true };
}
