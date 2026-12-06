import { GenericLiteralDataText } from "../../../primitives/LiteralDataText/GenericLiteralDataText";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { start: number; x: number; y: number };

/** Measures the exact byte offset at its position above the chunk. */
export function ByteOffsetLabel({ start, x, y }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const value = String(start);
  const slot = getLiteralDataTextSlot({
    theme,
    item: "resumable-byte-transfer",
    slotId: `offsets.${start}`,
    fieldPath: ["file", "chunkBytes"],
    text: value,
    x,
    y,
    width: STOCK_TEXT_CANVAS.width,
  });
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <LiteralDataText {...{ value, x, y }} />
  ) : (
    <GenericLiteralDataText
      {...{ value, x, y }}
      highlight={theme.semantic.color.highlight}
      role={slot.role}
      style={{ ...fitted.style, textTransform: "none" }}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    />
  );
}
