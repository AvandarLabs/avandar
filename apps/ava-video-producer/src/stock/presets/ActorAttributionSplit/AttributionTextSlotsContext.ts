import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
/**
 * Intrinsic checked labels supplied to ActorAttributionSplit and its children.
 */
export const AttributionTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/**
 * Reads full-state labels before each actor or stamp applies its group pose.
 */
export function useAttributionTextSlots(): readonly TextSlot[] {
  const slots = useContext(AttributionTextSlotsContext);
  if (!slots) {
    throw new Error("Missing attribution text slots provider");
  }
  return slots;
}
