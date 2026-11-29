import { createContext, useContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Shared intrinsic slots for the triage drawing consumers. */
export const TriageTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
/** Reads authored geometry for the triage text drawing consumers. */
export function useTriageTextSlots(): readonly TextSlot[] {
  const slots = useContext(TriageTextSlotsContext);
  if (!slots) {
    throw new Error("Missing triage text slots provider");
  }
  return slots;
}
