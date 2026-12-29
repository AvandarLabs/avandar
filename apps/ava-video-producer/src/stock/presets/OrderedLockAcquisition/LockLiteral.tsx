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

/** The largest letters that the longest ID has room for. */
const MOST_SIZE = 12;
/** The widest line of an ID, on a tray, on a tile and in the list. */
const MOST_WIDTH = 176;

/** A theme's letter spacing, as far as an ID of this length has room. */
function _getSpacing({
  letterSpacing,
  numLetters,
  fontSize,
}: Readonly<{
  letterSpacing: number | undefined;
  numLetters: number;
  fontSize: number;
}>): number | undefined {
  // No letter is wider than the type size.
  const free = MOST_WIDTH / fontSize / Math.max(1, numLetters) - 1;
  return letterSpacing && Math.min(letterSpacing, Math.max(0, free));
}

/**
 * An exact ID including visible whitespace, measured at its painted baseline.
 * It is set at the theme's data size, as far as there is room for it.
 */
export function LockLiteral({
  value,
  x,
  y,
  color,
  fit: { container, bounds, ...source },
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const themed = getLiteralDataTextSlot({
    ...source,
    theme,
    item: "ordered-lock-acquisition",
    text: value,
    x,
    y,
    width: bounds?.width ?? STOCK_TEXT_CANVAS.width,
    availableBounds: bounds,
  });
  const fontSize = Math.min(themed.fontSize, MOST_SIZE);
  const letterSpacing = _getSpacing({
    letterSpacing: themed.role.letterSpacing,
    numLetters: value.length,
    fontSize,
  });
  const role = { ...themed.role, fontSize, letterSpacing };
  const slot = { ...themed, fontSize, role };
  const measured = measureSlotForPaint({
    collector,
    slot: container ? withContainer({ slot, container }) : slot,
  });
  const scale = fontSize / themed.fontSize;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size, whatever was measured,
   * so its rows are scaled. Measured fonts are painted as measured. */
  return measured?.profile === "classic" && scale < 1 ? (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <PaintedLiteralDataText
        fitted={measured}
        position={{ x: 0, y: 0 }}
        color={color}
      />
    </g>
  ) : (
    <PaintedLiteralDataText fitted={measured} color={color} />
  );
}
