import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAIR } from "../stationLayout.constants";
import type { ReactNode } from "react";

type Props = {
  value: string;
  index: number;
  field: "expected" | "observed";
  box: { x: number; y: number; width: number; height: number };
  color: string | undefined;
};

/** The largest a value is painted, so that 20 letters stay in their slot. */
const LARGEST_SIZE = 16;
/** The middle of a capital over its baseline, for each unit of its size. */
const MIDDLE = 0.36;

/** A value letter by letter, with a mark for every space in it. */
export function ExactValue({
  value,
  index,
  field,
  box: { x, y, width, height },
  color,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const left = x + PAIR.padding;
  const inner = { x: left, width: width - 2 * PAIR.padding };
  const literal = getLiteralDataTextSlot({
    theme,
    item: "expectation-overlay-check",
    slotId: `tests.${index}.${field}`,
    fieldPath: ["tests", index, field],
    text: value,
    ...inner,
    y,
    availableBounds: { ...inner, y, height },
  });
  const fontSize = Math.min(literal.fontSize, LARGEST_SIZE);
  // Exact data keeps its own spacing, so letters set apart change no value.
  const role = { ...literal.role, fontSize, letterSpacing: undefined };
  const baseline = y + height / 2 + MIDDLE * fontSize;
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...literal, fontSize, role, y: baseline },
  });
  const painted = <PaintedLiteralDataText fitted={fitted} color={color} />;
  const scale = fontSize / literal.fontSize;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Only text without measured glyphs is painted at the theme's own size. */
  return scale < 1 && fitted?.profile === "classic" ? (
    <g transform={`translate(${left} ${baseline}) scale(${scale})`}>
      <g transform={`translate(${-left} ${-baseline})`}>{painted}</g>
    </g>
  ) : (
    painted
  );
}
