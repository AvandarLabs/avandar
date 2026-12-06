import { GenericText } from "../../graphics-common/GenericText";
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
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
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
  ) : (
    <GenericText
      x={slot.x}
      y={slot.y}
      anchor="start"
      role={slot.role}
      style={fitted.style}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    >
      {slot.text}
    </GenericText>
  );
}
