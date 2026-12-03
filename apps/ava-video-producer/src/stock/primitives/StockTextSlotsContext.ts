import { createContext } from "react";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
/** Intrinsic slots shared by stock preset roots and their painted children. */
export const StockTextSlotsContext = createContext<
  readonly TextSlot[] | undefined
>(undefined);
