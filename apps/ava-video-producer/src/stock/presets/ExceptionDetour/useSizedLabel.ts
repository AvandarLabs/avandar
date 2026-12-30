import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { useThemedRoom, type ThemedRoom } from "./useThemedRoom";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** A measured label and the size of what it paints. */
export type SizedLabel = {
  fitted: StockTextLayout | undefined;
  width: number;
  height: number;
  /** From the top of its letters to its first baseline. */
  ascent: number;
};

/**
 * Measures a label and how much room its letters take, for labels whose place
 * depends on their size, for example one that stands on top of a route.
 */
export function useSizedLabel(room: Readonly<ThemedRoom>): SizedLabel {
  const fitted = useLabelInRoom(useThemedRoom(room));
  if (!fitted) {
    return { fitted, width: 0, height: 0, ascent: 0 };
  }
  const { above, below } = getLetterReachFromLayout(fitted);
  return {
    fitted,
    width: getPaintedWidthFromLayout(fitted),
    height: above + getLastBaselineRise(fitted) + below,
    ascent: above,
  };
}
