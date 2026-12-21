import { useTextFitCollector } from "./useTextFitCollector";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { slot: TextSlot };

/**
 * Reports a slot at this point of the paint order and draws nothing. Place it
 * after the shape that encloses the text, so that shape is not an obstacle.
 */
export function TextFitSlot({ slot }: Readonly<Props>): ReactNode {
  useTextFitCollector()?.report(slot);
  return null;
}
