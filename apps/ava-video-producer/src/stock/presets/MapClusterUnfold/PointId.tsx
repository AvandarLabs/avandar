import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = Pick<TextFitHint, "bounds" | "unsupportedGeometry"> & {
  value: string;
  x: number;
  y: number;
  index: number;
};

/** Measures each literal member ID at its baseline in `PointRoster`. */
export function PointId({
  value,
  x,
  y,
  index,
  bounds,
  unsupportedGeometry,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getLiteralDataTextSlot({
    theme,
    item: "map-cluster-unfold",
    slotId: `points.${index}.id`,
    fieldPath: ["points", index, "id"],
    text: value,
    x,
    y,
    width: 312,
    availableBounds: bounds,
    unsupportedGeometry,
  });
  const measured = measureSlotForPaint({ collector, slot });
  return <PaintedLiteralDataText fitted={measured} />;
}
