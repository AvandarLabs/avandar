import { useContext } from "react";
import { getStockRawTextSlot } from "./stockTextSlots";
import { StockTextSlotsContext } from "./StockTextSlotsContext";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
/** Selects declared exact-data or raw text geometry for checked stock paint. */
export function useStockRawTextSlot(id: string): SingleLineTextSlot {
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  return getStockRawTextSlot(slots, id);
}
