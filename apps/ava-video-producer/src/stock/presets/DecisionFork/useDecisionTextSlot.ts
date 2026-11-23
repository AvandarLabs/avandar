import { useContext } from "react";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import { DecisionTextSlotsContext } from "./DecisionTextSlotsContext";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
/** Gives ForkLabel and DecisionSecondary their declared source identity. */
export function useDecisionTextSlot(slotId?: string): TextSlot | undefined {
  const slots = useContext(DecisionTextSlotsContext);
  return slots && slotId ? getStockTextSlot(slots, slotId) : undefined;
}
