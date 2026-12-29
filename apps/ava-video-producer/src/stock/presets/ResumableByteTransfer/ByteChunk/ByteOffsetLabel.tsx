import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { start: number; x: number; y: number };

/** Measures the exact byte offset at its position above the chunk. */
export function ByteOffsetLabel({ start, x, y }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getLiteralDataTextSlot({
    theme,
    item: "resumable-byte-transfer",
    slotId: `offsets.${start}`,
    fieldPath: ["file", "chunkBytes"],
    text: String(start),
    x,
    y,
    width: STOCK_TEXT_CANVAS.width,
  });
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedLiteralDataText fitted={fitted} />;
}
