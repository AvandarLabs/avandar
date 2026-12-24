import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { BAR_HEIGHT, type ChartLayout } from "./getChartLayoutFromInput";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ChartFocusEdit.schema";

/** The focused category's name over its bar, right of the pointer. */
const NAME = { inset: 20, rise: 9, width: 520, size: 14 } as const;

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
  const fitted = useLabelInRoom({
    text,
    x: layout.plot.left + NAME.inset,
    y: barTop - NAME.rise,
    width: NAME.width,
    fontSize: NAME.size,
    maxLines: 1,
    bottom: barTop,
    fit: {
      slotId: "focusName",
      fieldPath: index < 0 ? ["focusId"] : ["categories", index, "label"],
    },
  });
  return text === "" ? undefined : fitted;
}
