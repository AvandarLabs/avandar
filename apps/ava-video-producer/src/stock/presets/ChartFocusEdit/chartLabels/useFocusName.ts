import { BAR_HEIGHT, type ChartLayout } from "../getChartLayoutFromInput";
import { useChartLabels } from "./useChartLabels";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChartFocusEdit.schema";

/** The focused category's name over its bar, right of the pointer. */
const NAME = { inset: 20, width: 520 };
/** The free space over the bar, and the room for the name over that. */
const LIFT = 6;
const ROOM_ABOVE = 32;
/** How far letters hang under their baseline, as a share of their size. */
const TAIL = 3 / 14;

/**
 * Measures the name that `FocusPointer` paints, because the rules under it
 * have to know how wide it is. Undefined without a focus or a name.
 */
export function useFocusName({
  input,
  layout,
}: Readonly<{ input: Input; layout: ChartLayout }>):
  | StockTextLayout
  | undefined {
  const { categories, focusId, treatment } = input;
  const index = categories.findIndex(({ id }) => {
    return treatment !== "direct-labels" && id === focusId;
  });
  const text = categories[index]?.label.trim() ?? "";
  const barTop = (layout.rows[index]?.centerY ?? 0) - BAR_HEIGHT / 2;
  const foot = barTop - LIFT;
  const [fitted] = useChartLabels({
    getRooms:
      text === ""
        ? []
        : [
            (fontSize) => {
              return {
                text,
                x: layout.plot.left + NAME.inset,
                y: foot - TAIL * fontSize,
                width: NAME.width,
                maxLines: 1,
                top: foot - ROOM_ABOVE,
                bottom: barTop,
                fit: {
                  slotId: "focusName",
                  fieldPath: ["categories", index, "label"],
                },
              };
            },
          ],
  });
  return fitted;
}
