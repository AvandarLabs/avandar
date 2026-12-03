import { createContext } from "react";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
/**
 * Intrinsic slots supplied by DecisionTextSlots to the fork's text consumers.
 */
export const DecisionTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
