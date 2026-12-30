import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OUTBOX_CARD } from "./outboxLayout.constants";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  color?: string;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  container: TextFitContainer;
  /** Everything it shows while it is being written. */
  envelopeTexts?: readonly string[];
};

/** The largest letters that the longest value has room for on a card. */
const MOST_SIZE = 12;

/** A theme's letter spacing, as far as a value of this length has room. */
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
  const free = OUTBOX_CARD.wordsWidth / fontSize / Math.max(1, numLetters) - 1;
  return letterSpacing && Math.min(letterSpacing, Math.max(0, free));
}

/**
 * Exact data including visible whitespace, measured at its painted baseline.
 * It is set at the theme's data size, as far as its card has room for it.
 */
export function OutboxLiteral({
  value,
  x,
  y,
  color,
  container,
  ...source
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const themed = getLiteralDataTextSlot({
    item: "atomic-outbox-commit",
    theme,
    text: value,
    x,
    y,
    width: STOCK_TEXT_CANVAS.width,
    ...source,
  });
  const fontSize = Math.min(themed.fontSize, MOST_SIZE);
  const longest = source.envelopeTexts?.at(-1) ?? value;
  const letterSpacing = _getSpacing({
    letterSpacing: themed.role.letterSpacing,
    numLetters: longest.length,
    fontSize,
  });
  const role = { ...themed.role, fontSize, letterSpacing };
  const slot = { ...themed, fontSize, role };
  const measured = measureSlotForPaint({
    collector,
    slot: withContainer({ slot, container }),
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
