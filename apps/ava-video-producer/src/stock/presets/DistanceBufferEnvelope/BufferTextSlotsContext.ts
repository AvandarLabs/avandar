import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Intrinsic checked text slots for drawing consumers. */
export const BufferTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/** Reads the complete fixed buffer text inventory. */
export function useBufferTextSlots(): readonly TextSlot[] {
  const slots = useContext(BufferTextSlotsContext);
  if (!slots) {
    throw new Error("Missing buffer text slots provider");
  }
  return slots;
}
