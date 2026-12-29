import { Motion } from "../../../motion";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import type { ChartLabelFit } from "./chartLabels/chartLabels.types";
import type { LabelBox } from "./ChartRule";
import type { ChartLayout } from "./getChartLayoutFromInput";

/** The left edge of every number on its way from the rail to its bar. */
export function getNumberLeftsFromLayout({
  layout,
  move,
}: Readonly<{ layout: ChartLayout; move: number }>): number[] {
  return layout.rows.map(({ number }) => {
    return Motion.mix({ t: move, from: number.railX, to: number.barX });
  });
}

/** The boxes of the numbers, for the rules they stand on or pass over. */
export function getNumberBoxesFromLayout({
  layout,
  lefts,
}: Readonly<{ layout: ChartLayout; lefts: readonly number[] }>): LabelBox[] {
  return layout.rows.map(({ centerY, number: { box } }, index) => {
    return {
      left: lefts[index],
      right: lefts[index] + box.width,
      top: centerY - box.above,
      bottom: centerY + box.below,
    };
  });
}

/** The box of a measured single line, for the rules it stands on. */
export function getNameBoxFromLabel({
  fitted,
  scale,
}: Readonly<ChartLabelFit>): LabelBox {
  const { x, y } = fitted.slot;
  const { above, below } = getLetterReachFromLayout(fitted);
  return {
    left: x,
    right: x + getPaintedWidthFromLayout(fitted) * scale,
    top: y - above * scale,
    bottom: y + below * scale,
  };
}
