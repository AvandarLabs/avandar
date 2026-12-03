import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Intrinsic checked text slots for drawing consumers. */
export const GridTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/** Reads intrinsic fixed and co-moving grid text slots. */
export function useGridTextSlots(): readonly TextSlot[] {
  const slots = useContext(GridTextSlotsContext);
  if (!slots) {
    throw new Error("Missing grid text slots provider");
  }
  return slots;
}
