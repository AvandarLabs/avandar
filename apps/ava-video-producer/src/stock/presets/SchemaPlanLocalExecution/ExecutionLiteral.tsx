import { ClassicLiteralDataText } from "../../primitives/LiteralDataText/ClassicLiteralDataText";
import { GenericLiteralDataText } from "../../primitives/LiteralDataText/GenericLiteralDataText";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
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
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicLiteralDataText value={value} x={x} y={y} />
  ) : (
    <GenericLiteralDataText
      value={value}
      x={x}
      y={y}
      highlight={theme.semantic.color.highlight}
      role={theme.semantic.text.graphic.data}
      style={fitted.style}
      run={fitted.layout.lines[0]?.run}
      slotId={slotId}
    />
  );
}
