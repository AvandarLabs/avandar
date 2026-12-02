import { useTextFitCollector } from "./TextFitCollectorContext";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

/**
 * Reports a slot at this point of the paint order and draws nothing. Place it
 * after the shape that encloses the text, so that shape is not an obstacle.
 */
export function TextFitSlot({ slot }: Readonly<{ slot: TextSlot }>): ReactNode {
  useTextFitCollector()?.report(slot);
  return null;
}
