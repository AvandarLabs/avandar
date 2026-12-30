import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { useThemedRoom, type ThemedRoom } from "./useThemedRoom";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** A measured label and the height of what it paints. */
export type SizedLabel = {
  fitted: StockTextLayout | undefined;
  height: number;
  /** From the top of its letters to its first baseline. */
  ascent: number;
};

/**
 * Measures a label that takes at most `maxHeight`, for labels whose place
 * depends on their height, for example a conclusion that stands on top of its
 * connective.
 */
export function useSizedLabel({
  maxHeight,
  ...room
}: Readonly<Omit<ThemedRoom, "bottom"> & { maxHeight: number }>): SizedLabel {
  const bottom = room.y - room.fontSize + maxHeight;
  const fitted = useLabelInRoom(useThemedRoom({ ...room, bottom }));
  if (!fitted || room.text.trim() === "") {
    return { fitted, height: 0, ascent: 0 };
  }
  const { above } = getLetterReachFromLayout(fitted);
  return {
    fitted,
    height:
      above + getLastBaselineRise(fitted) + getLastLineDepthFromLayout(fitted),
    ascent: above,
  };
}
