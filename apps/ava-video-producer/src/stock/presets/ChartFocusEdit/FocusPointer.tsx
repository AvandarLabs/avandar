import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BAR_HEIGHT, type ChartLayout } from "./getChartLayoutFromInput";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: ChartLayout;
  /** The focused name, measured in its place, or undefined without one. */
  fittedName: StockTextLayout | undefined;
  /** How far the pointer has appeared. */
  arrival: number;
};

/** The pointer, from the bar's corner and up. Its tip is lifted off the bar. */
const POINTER = { inset: 3, width: 11, height: 9, lift: 6 };

/**
 * Points at the focused bar and says which category it is. It has the color
 * of text, because the accent belongs to the bars. A category without a name
 * gets the pointer alone, and a chart without a focus gets none.
 */
export function FocusPointer({
  input,
  layout,
  fittedName,
  arrival,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const focused = input.categories.findIndex(({ id }) => {
    return id === input.focusId;
  });
  if (focused < 0) {
    return null;
  }
  const left = layout.plot.left + POINTER.inset;
  const barTop = layout.rows[focused].centerY - BAR_HEIGHT / 2;
  const tipY = barTop - POINTER.lift;
  const topY = tipY - POINTER.height;
  return (
    <g data-context={input.categories[focused].id} opacity={arrival}>
      <path
        d={`M${left} ${topY}H${left + POINTER.width}L${left + POINTER.width / 2} ${tipY}Z`}
        fill={color.text}
      />
      <PaintedFitText fitted={fittedName} color={color.text} />
    </g>
  );
}
