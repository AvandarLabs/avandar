import { GenericText } from "../../../graphics-common/GenericText";
import {
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  workUnits: number;
  value: {
    x: number;
    y: number;
    fill: string;
    fontSize: number;
    fontFamily: string;
  };
};

/** Measures and paints the native work quantity for `ReadinessRibbonLabels`. */
export function ReadinessWorkValue({
  index,
  workUnits,
  value,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getStockRawSlot(theme, {
    item: "readiness-latch",
    slotId: `participants.${index}.workUnits`,
    fieldPath: ["participants", index, "workUnits"],
    text: String(workUnits),
    x: value.x,
    y: value.y,
    width: STOCK_TEXT_CANVAS.width,
    nativeAttributes: true,
  });
  const role = { ...slot.role, fontWeight: theme.atomic.fontWeight.regular };
  const fitted = measureSlotForPaint({ collector, slot: { ...slot, role } });
  if (!fitted || fitted.profile === "classic") {
    return fitted ? <text {...value}>{workUnits}</text> : null;
  }
  return (
    <GenericText
      x={value.x}
      y={value.y}
      fill={value.fill}
      anchor="start"
      role={role}
      style={fitted.style}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    >
      {slot.text}
    </GenericText>
  );
}
