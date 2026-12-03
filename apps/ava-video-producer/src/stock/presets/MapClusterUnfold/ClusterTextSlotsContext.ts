import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Shared intrinsic slots for the cluster drawing consumers. */
export const ClusterTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/** Reads authored geometry for the cluster text drawing consumers. */
export function useClusterTextSlots(): readonly TextSlot[] {
  const slots = useContext(ClusterTextSlotsContext);
  if (!slots) {
    throw new Error("Missing cluster text slots provider");
  }
  return slots;
}
