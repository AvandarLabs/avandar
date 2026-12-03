import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
/** Intrinsic text geometry for the choropleth drawing children. */
export const ClassTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/** Supplies authored slots to choropleth label drawing. */
export function useClassTextSlots(): readonly TextSlot[] {
  const slots = useContext(ClassTextSlotsContext);
  if (!slots) {
    throw new Error("Missing choropleth text slots provider");
  }
  return slots;
}
