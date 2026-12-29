import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TOTALS } from "../clusterPlaces.constants";
import { getLabelLayout } from "../getLabelLayout";
import { GrowingLabel } from "../GrowingLabel";
import type { Total, TotalTypes } from "./clusterTotals.types";
import type { ReactNode } from "react";

type Props = {
  total: Total;
  /** What is counted, in words. */
  unit: string;
  types: TotalTypes;
};

/** The lines of a room for one. Letters set far apart then move closer. */
const ONE_LINE = 2;

/** A figure with its unit right beside it, however wide the figure is. */
export function TotalFigure({
  total: { id, value, x, right, countedField },
  unit,
  types,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const y = TOTALS.figureY + types.figure.drop;
  const figure = {
    ...{ text: String(value), x, y },
    width: TOTALS.figureWidth,
    fontSize: types.figure.fontSize,
    maxLines: ONE_LINE,
    bottom: TOTALS.figureBottom,
  };
  const layout = getLabelLayout({ ...figure, role });
  const figureWidth = layout ? getPaintedWidthFromLayout(layout) : 0;
  const unitX = x + figureWidth + TOTALS.unitGap;
  return (
    <g>
      <LabelInRoom
        {...figure}
        fit={{ slotId: `counts.${id}`, fieldPath: [countedField] }}
      />
      <GrowingLabel
        text={unit}
        type={types.unit}
        x={unitX}
        y={TOTALS.unitTop}
        restY={y}
        width={right - unitX}
        grows="both"
        maxLines={TOTALS.unitLines}
        bottom={TOTALS.unitBottom}
        fit={{ slotId: `copy.unit.${id}`, fieldPath: ["copy", "unit"] }}
      />
    </g>
  );
}
