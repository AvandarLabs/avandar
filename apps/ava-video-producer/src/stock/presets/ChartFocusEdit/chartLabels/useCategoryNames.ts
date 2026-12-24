import {
  FIGURE_HEIGHT,
  LABEL_GAP,
  type ChartLayout,
} from "../getChartLayoutFromInput";
import { useChartLabels } from "./useChartLabels";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChartFocusEdit.schema";

/** The room for a name, in the outer lane and next to the bar. */
export const NAME_WIDTH = 176;
/** How far a name reaches over the middle of its bar. */
const ROOM_ABOVE = 17;
/** How far its last line may reach under its first baseline. */
const ROOM_BELOW = 42;

/**
 * Measures every name in its place next to its bar, where `CategoryName` moves
 * it to. All names have one size, so that no category looks more important.
 */
export function useCategoryNames({
  categories,
  layout,
}: Readonly<{
  categories: Input["categories"];
  layout: ChartLayout;
}>): Array<StockTextLayout | undefined> {
  return useChartLabels({
    getRooms: categories.map(({ label }, index) => {
      const { centerY } = layout.rows[index];
      return (fontSize) => {
        // The baseline that puts a single line level with the bar.
        const y = centerY + (FIGURE_HEIGHT * fontSize) / 2;
        return {
          text: label,
          x: layout.plot.left - LABEL_GAP,
          y,
          width: NAME_WIDTH,
          maxLines: 3,
          anchor: "end",
          top: centerY - ROOM_ABOVE,
          bottom: y + ROOM_BELOW,
          fit: {
            slotId: `categories.${index}.label`,
            fieldPath: ["categories", index, "label"],
          },
        };
      };
    }),
  });
}
