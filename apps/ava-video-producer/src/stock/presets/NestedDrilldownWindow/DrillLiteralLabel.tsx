import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { withEnclosingBounds } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  width: number;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  container?: TextFitContainer;
};

/**
 * Measures literal labels for `DrillBreadcrumbLevel`,
 * `DrillParentCompartment`, and `DrillSubgroupCompartment`, with native
 * Classic paint.
 */
export function DrillLiteralLabel({
  value,
  container,
  ...position
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getLiteralDataTextSlot({
    ...position,
    theme,
    item: "nested-drilldown-window",
    text: value,
    availableBounds: STOCK_TEXT_CANVAS,
    unsupportedGeometry:
      container && theme.semantic.sketch.box.roughness
        ? "rough-box"
        : undefined,
  });
  const measured = measureSlotForPaint({
    collector,
    slot: container ? withEnclosingBounds({ slot, container }) : slot,
  });
  return <PaintedLiteralDataText fitted={measured} />;
}
