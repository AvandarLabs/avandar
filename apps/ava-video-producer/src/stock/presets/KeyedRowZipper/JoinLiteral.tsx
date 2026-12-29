import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  color?: string;
  fit: Required<Pick<TextFitHint, "slotId" | "fieldPath">> &
    Pick<TextFitHint, "container" | "bounds">;
};

/** Measures exact data including visible whitespace at its painted baseline. */
export function JoinLiteral({
  value,
  x,
  y,
  color,
  fit,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { slotId, fieldPath, container, bounds } = fit;
  const slot = getLiteralDataTextSlot({
    theme,
    item: "keyed-row-zipper",
    slotId,
    fieldPath,
    text: value,
    x,
    y,
    width: bounds?.width ?? STOCK_TEXT_CANVAS.width,
    availableBounds: bounds,
  });
  const measured = measureSlotForPaint({
    collector,
    slot: container ? withContainer({ slot, container }) : slot,
  });
  return <PaintedLiteralDataText fitted={measured} color={color} />;
}
