import { PaintedSvgText } from "../../graphics-common/PaintedSvgText/PaintedSvgText";
import {
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { count: number };

/** Measures the source total and retains its native Classic text span. */
export function TriageTotal({ count }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const body = GraphicThemeHooks.useGraphicTokens().text.graphic.body;
  const slot = getStockRawSlot(theme, {
    item: "coordinate-quality-triage",
    slotId: "total",
    fieldPath: ["rows"],
    text: String(count),
    x: 880,
    y: 553,
    width: STOCK_TEXT_CANVAS.width,
    roleName: "body",
    inheritedFamily: true,
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return (
    <PaintedSvgText fitted={fitted}>
      <text
        data-row-total={count}
        x={slot.x}
        y={slot.y}
        fontSize={body.fontSize}
        fontWeight={body.fontWeight}
        fill={body.color}
      >
        <tspan>{count}</tspan>
      </text>
    </PaintedSvgText>
  );
}
