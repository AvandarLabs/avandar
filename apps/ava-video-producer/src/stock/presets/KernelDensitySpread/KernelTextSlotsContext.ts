import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
/** Intrinsic text geometry for the kernel drawing children. */
export const KernelTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/** Supplies authored slots to kernel label drawing. */
export function useKernelTextSlots(): readonly TextSlot[] {
  const slots = useContext(KernelTextSlotsContext);
  if (!slots) {
    throw new Error("Missing kernel text slots provider");
  }
  return slots;
}
