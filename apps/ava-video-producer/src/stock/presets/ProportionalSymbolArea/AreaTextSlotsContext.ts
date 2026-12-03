import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
/** Intrinsic text geometry for the area-symbol drawing children. */
export const AreaTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/** Supplies authored slots to area-symbol label drawing. */
export function useAreaTextSlots(): readonly TextSlot[] {
  const slots = useContext(AreaTextSlotsContext);
  if (!slots) {
    throw new Error("Missing area-symbol text slots provider");
  }
  return slots;
}
