import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getTextLinesFromLayout,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/** A text and the room the drawing keeps for it. */
export type BatteryTextBox = {
  text: string;
  x: number;
  /** The first baseline. */
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  anchor?: "start" | "middle" | "end";
  /** The lowest a letter may reach. */
  bottom: number;
};

/** How a text stands in its box. */
export type BatteryTextLayout = {
  /** The theme's line height, or less where the box has no room for it. */
  lineHeight: number;
  numLines: number;
  lastBaseline: number;
};

/** The line height every box has room for at its fullest. */
const ROOMY_LINE_HEIGHT = 1.3;
/** How far a letter reaches below its baseline, as a share of its size. */
const DESCENT = 0.25;

/** Lines the text takes. The distance between them does not change it. */
function _getNumLines({
  box,
  role,
}: Readonly<{ box: BatteryTextBox; role: ResolvedTypeStyle }>): number {
  const measured = getStockTextLayoutFromSlot(
    getWrappedSlotFromHint({
      ...box,
      role,
      item: "battery-dispatch-balance",
      tokenPath: "text.graphic.data",
      normalizeWhitespace: true,
      breakLongWords: true,
    }),
  );
  // Text no font can draw is reported where it paints, not here.
  return measured.ok
    ? Math.max(1, getTextLinesFromLayout(measured.value).length)
    : 1;
}

/**
 * Where the lines of a text come to stand under one theme. The theme's line
 * height is kept as long as the lines fit their box. Lines that would run
 * into what stands below move together, only as far as they need to.
 * `BatteryText` paints with it, and a drawing can place what follows the text
 * by it.
 */
export function getBatteryTextLayout({
  box,
  role,
}: Readonly<{
  box: BatteryTextBox;
  role: ResolvedTypeStyle;
}>): BatteryTextLayout {
  const { y, bottom, fontSize } = box;
  const numLines = _getNumLines({ box, role });
  const gaps = (numLines - 1) * fontSize;
  const wanted = role.lineHeight ?? ROOMY_LINE_HEIGHT;
  const room = bottom - DESCENT * fontSize - y;
  const lineHeight =
    gaps === 0
      ? wanted
      : Math.min(wanted, Math.max(ROOMY_LINE_HEIGHT, room / gaps));
  return { lineHeight, numLines, lastBaseline: y + gaps * lineHeight };
}
