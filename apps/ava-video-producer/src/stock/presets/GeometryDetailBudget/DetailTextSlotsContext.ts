import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Intrinsic checked text slots for drawing consumers. */
export const DetailTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/** Reads the complete fixed detail text inventory. */
export function useDetailTextSlots(): readonly TextSlot[] {
  const slots = useContext(DetailTextSlotsContext);
  if (!slots) {
    throw new Error("Missing detail text slots provider");
  }
  return slots;
}
