import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { LABEL_GAP } from "../getChartLayoutFromInput";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChartFocusEdit.schema";

/** The room for a name, in the outer lane and next to the bar. */
export const NAME_WIDTH = 176;
/** A fitted size, which `useLabelInRoom` checks against measured widths. */
export const NAME_FONT_SIZE = 14;
/** How far a name's last line may stand below its first one. */
const MOST_RISE = 38;
/** The room for the tails of its last line. */
const TAIL_ROOM = 4;

/**
 * Measures a name in its place next to the bar, where `CategoryName` moves it
 * to. Undefined for a category without a name.
 */
export function useCategoryName({
  category,
  index,
  zeroX,
  middleY,
}: Readonly<{
  category: Input["categories"][number];
  index: number;
  /** The left end of the bar. */
  zeroX: number;
  /** The baseline of a name that has only one line. */
  middleY: number;
}>): StockTextLayout | undefined {
  return useLabelInRoom({
    text: category.label,
    x: zeroX - LABEL_GAP,
    y: middleY,
    width: NAME_WIDTH,
    fontSize: NAME_FONT_SIZE,
    maxLines: 3,
    anchor: "end",
    bottom: middleY + MOST_RISE + TAIL_ROOM,
    fit: {
      slotId: `categories.${index}.label`,
      fieldPath: ["categories", index, "label"],
    },
  });
}
