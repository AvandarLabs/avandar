import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { POINT_LIST } from "../MapClusterUnfold.constants";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  index: number;
  /** How large it is drawn, as a share of the theme's own size. */
  scale: number;
};

/**
 * Measures each literal member ID at its baseline in `PointRoster`. A theme's
 * large letters are drawn smaller where the row has no room for them.
 */
export function PointId({
  value,
  x,
  y,
  index,
  scale,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getLiteralDataTextSlot({
    ...{ theme, x, y },
    item: "map-cluster-unfold",
    slotId: `points.${index}.id`,
    fieldPath: ["points", index, "id"],
    text: value,
    width: POINT_LIST.x + POINT_LIST.width - x,
    availableBounds: STOCK_TEXT_CANVAS,
  });
  const measured = measureSlotForPaint({ collector, slot });
  return scale === 1 ? (
    <PaintedLiteralDataText fitted={measured} />
  ) : (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <PaintedLiteralDataText fitted={measured} position={{ x: 0, y: 0 }} />
    </g>
  );
}
