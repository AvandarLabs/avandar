import { PaintedSvgText } from "../../../graphics-common/PaintedSvgText/PaintedSvgText";
import {
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { count: number; y: number };

/** The largest number that stays clear of the last row, over its baseline. */
const LARGEST = 27;

/** The number of supplied rows, in the type of the tallies. */
export function TotalNumber({ count, y }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { body } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const slot = getStockRawSlot(theme, {
    item: "coordinate-quality-triage",
    slotId: "total",
    fieldPath: ["rows"],
    text: String(count),
    x: 880,
    y,
    width: STOCK_TEXT_CANVAS.width,
    roleName: "body",
    inheritedFamily: true,
  });
  const fontSize = Math.min(body.fontSize, LARGEST);
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, fontSize },
  });
  return (
    <PaintedSvgText fitted={fitted}>
      <text
        data-row-total={count}
        x={slot.x}
        y={slot.y}
        fontSize={fontSize}
        fontWeight={body.fontWeight}
        fill={body.color}
      >
        <tspan>{count}</tspan>
      </text>
    </PaintedSvgText>
  );
}
