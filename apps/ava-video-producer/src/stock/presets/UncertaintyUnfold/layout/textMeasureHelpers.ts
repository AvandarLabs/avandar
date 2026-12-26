import { isDefined } from "@avandar/utils";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getSlotFromText } from "./getSlotFromText";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { MeasuredText, TextBlock } from "./TextBlock.types";

/** The line height every font can be set at without its lines meeting. */
export const SAFE_LINE_HEIGHT = 1.3;

/** Ink reach above and below a baseline, as a share of the type size. */
const INK = { above: 1, below: 0.3 };

/**
 * Breaks one text into its lines, for the layout to reserve room for. A text
 * the font cannot set in its column counts as a full one, and its slot then
 * reports why when it is painted.
 */
export function measureText({
  text,
  role,
}: Readonly<{ text: TextBlock; role: ResolvedTypeStyle }>): MeasuredText {
  const measured = getStockTextLayoutFromSlot(
    getSlotFromText({
      text: {
        ...text,
        x: 0,
        y: 0,
        anchor: "start",
        lineHeight: SAFE_LINE_HEIGHT,
      },
      role,
    }),
  );
  return measured.ok
    ? {
        ...text,
        inkWidth: measured.value.width,
        numLines: getTextLinesFromLayout(measured.value).length,
      }
    : { ...text, inkWidth: text.width, numLines: text.maxLines };
}

/** Height of a text's ink from the top of its first line to its last. */
export function getTextHeight({
  text,
  lineHeight,
}: Readonly<{ text: MeasuredText; lineHeight: number }>): number {
  const { fontSize, numLines } = text;
  return fontSize * (INK.above + INK.below + (numLines - 1) * lineHeight);
}

/** Height of texts on top of each other, with one gap between any two. */
export function getStackHeight({
  texts,
  gap,
  lineHeight,
}: Readonly<{
  texts: ReadonlyArray<MeasuredText | undefined>;
  gap: number;
  lineHeight: number;
}>): number {
  return texts.filter(isDefined).reduce((total, text) => {
    return total + gap + getTextHeight({ text, lineHeight });
  }, -gap);
}

/** The first baseline of a text whose ink starts at `top`. */
export function getBaselineFromTop({
  text,
  top,
}: Readonly<{ text: MeasuredText; top: number }>): number {
  return top + text.fontSize * INK.above;
}
