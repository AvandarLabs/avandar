import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  value: string;
  /** The cell it stands in. */
  box: { x: number; y: number; width: number; height: number };
  fieldPath: readonly [string, string];
};

/** The largest letters that the longest value has room for. */
const MOST_SIZE = 12;
/** From the edge of a cell to its value. */
const INSET = 10;
/** From the top of a cell to the baseline of its value. */
const BASELINE = 20;

/** A theme's letter spacing, as far as a value of this length has room. */
function _getSpacing({
  letterSpacing,
  numLetters,
  room,
}: Readonly<{
  letterSpacing: number | undefined;
  numLetters: number;
  /** The width for all letters, in parts of the type size. */
  room: number;
}>): number | undefined {
  // No letter is wider than the type size.
  const free = room / Math.max(1, numLetters) - 1;
  return letterSpacing && Math.min(letterSpacing, Math.max(0, free));
}

/** The value as the theme sets exact data, no larger than its cell allows. */
function useContextValueSlot({ value, box, fieldPath }: Readonly<Props>) {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slot = getLiteralDataTextSlot({
    theme,
    item: "charge-reference-alignment",
    slotId: fieldPath.join("."),
    fieldPath,
    text: value,
    x: box.x + INSET,
    y: box.y + BASELINE,
    width: box.width - 2 * INSET,
  });
  const fontSize = Math.min(slot.fontSize, MOST_SIZE);
  const letterSpacing = _getSpacing({
    letterSpacing: slot.role.letterSpacing,
    numLetters: value.length,
    room: (box.width - 2 * INSET) / fontSize,
  });
  const container = {
    left: box.x,
    top: box.y,
    width: box.width,
    height: box.height,
    radius: 0,
    stroke: 0.5,
  };
  const role = { ...slot.role, fontSize, letterSpacing };
  return {
    slot: withContainer({ slot: { ...slot, fontSize, role }, container }),
    scale: fontSize / slot.fontSize,
  };
}

/** An exact value inside its cell, whitespace included. */
export function ContextValue(props: Readonly<Props>): ReactNode {
  const { slot, scale } = useContextValueSlot(props);
  const collector = useTextFitCollector();
  const color = useCardInk("surface");
  const fitted = measureSlotForPaint({ collector, slot });
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size, whatever was measured,
   * so its values are scaled. Measured fonts are painted as measured. */
  return fitted?.profile === "classic" && scale < 1 ? (
    <g transform={`translate(${slot.x} ${slot.y}) scale(${scale})`}>
      <PaintedLiteralDataText
        {...{ fitted, color }}
        position={{ x: 0, y: 0 }}
      />
    </g>
  ) : (
    <PaintedLiteralDataText {...{ fitted, color }} />
  );
}
