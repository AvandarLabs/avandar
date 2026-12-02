import { useContext } from "react";
import { useTextFitCollector } from "../textFit/TextFitCollectorContext";
import { getStockRawTextSlot } from "./stockTextSlots";
import { StockTextSlotsContext } from "./StockTextSlotsContext";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
/** Selects declared exact-data or raw text geometry for checked stock paint. */
export function useStockRawTextSlot(id: string): SingleLineTextSlot {
  const slots = useContext(StockTextSlotsContext);
  const collector = useTextFitCollector();
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const slot = getStockRawTextSlot(slots, id);
  // A producer already cleared these bounds of the shapes around them.
  collector?.report(slot, { clearsObstacles: false });
  return slot;
}
