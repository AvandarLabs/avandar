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

/** The largest a value is painted, so 26 letters stay on their card. */
const LARGEST_SIZE = 14;

/**
 * Measures exact data including visible whitespace at its painted baseline. A
 * theme's type size is followed as far as the card has room.
 */
export function ConflictLiteral({
  value,
  x,
  y,
  color,
  fit,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { slotId, fieldPath, container, bounds } = fit;
  const literal = getLiteralDataTextSlot({
    theme,
    item: "field-conflict-choice",
    slotId,
    fieldPath,
    text: value,
    x,
    y,
    width: bounds?.width ?? STOCK_TEXT_CANVAS.width,
    availableBounds: bounds,
  });
  const fontSize = Math.min(literal.fontSize, LARGEST_SIZE);
  // Exact data keeps its own spacing, so letters set apart change no value.
  const role = { ...literal.role, fontSize, letterSpacing: undefined };
  const slot = { ...literal, fontSize, role };
  const measured = measureSlotForPaint({
    collector,
    slot: container ? withContainer({ slot, container }) : slot,
  });
  const painted = <PaintedLiteralDataText fitted={measured} color={color} />;
  const scale = fontSize / literal.fontSize;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Only text without measured glyphs is painted at the theme's own size. */
  return scale < 1 && measured?.profile === "classic" ? (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g transform={`translate(${-x} ${-y})`}>{painted}</g>
    </g>
  ) : (
    painted
  );
}
