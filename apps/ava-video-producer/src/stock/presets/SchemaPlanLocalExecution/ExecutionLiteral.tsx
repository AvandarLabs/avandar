import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  fit: Required<Pick<TextFitHint, "slotId" | "fieldPath">> &
    Pick<TextFitHint, "bounds" | "container">;
};

/** Measures exact data with the marker and underline styling used at paint. */
export function ExecutionLiteral({
  value,
  x,
  y,
  fit,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { slotId, fieldPath, bounds, container } = fit;
  const authored = getLiteralDataTextSlot({
    theme,
    item: "schema-plan-local-execution",
    slotId,
    fieldPath,
    text: value,
    x,
    y,
    width: bounds?.width ?? STOCK_TEXT_CANVAS.width,
    availableBounds: bounds,
  });
  const slot = container
    ? withContainer({ slot: authored, container })
    : authored;
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedLiteralDataText fitted={fitted} />;
}
