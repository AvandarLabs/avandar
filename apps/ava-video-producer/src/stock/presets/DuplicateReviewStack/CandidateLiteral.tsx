import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  /** The data text role's color by default. */
  color?: string;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  container?: TextFitContainer;
};

/** The largest exact data is painted, so 22 letters stay on their card. */
const LARGEST_SIZE = 13;

/**
 * Checks exact data and keeps its whitespace markers at the painted pose. A
 * theme's type size is followed as far as the card has room.
 */
export function CandidateLiteral({
  value,
  x,
  y,
  color,
  slotId,
  fieldPath,
  container,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const literal = getLiteralDataTextSlot({
    item: "duplicate-review-stack",
    theme,
    slotId,
    fieldPath,
    text: value,
    x,
    y,
    width: STOCK_TEXT_CANVAS.width,
    unsupportedGeometry:
      container && theme.semantic.sketch.box.roughness
        ? "rough-box"
        : undefined,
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
