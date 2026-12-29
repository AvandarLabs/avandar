import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getTextLinesFromLayout,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/** A text and the room the drawing keeps for it. */
export type BatteryTextPlace = {
  text: string;
  x: number;
  /** The first baseline, for type small enough to stand on it. */
  y: number;
  width: number;
  maxLines: number;
  anchor?: "start" | "middle" | "end";
  /** The highest a letter may reach. Large type starts lower to respect it. */
  top: number;
  /** The lowest a letter may reach. */
  bottom: number;
};

/** A text in its place, in the size it is set in. */
export type BatteryTextBox = BatteryTextPlace & { fontSize: FitTextSize };

/** How a text stands in its place. */
export type BatteryTextLayout = {
  /** The first baseline. */
  baseline: number;
  /** The theme's line height, or less where the place has no room for it. */
  lineHeight: number;
  lastBaseline: number;
  /** The lowest a letter reaches. */
  lowest: number;
  /** Whether all of the text fits its place in this size. */
  isFitting: boolean;
  /** Whether it fits its width without a word broken in two. */
  hasWholeWords: boolean;
};

/** The closest that lines of one text are set to make room. */
const LEAST_LINE_HEIGHT = 1.3;
/** How far a letter reaches from its baseline, as a share of its size. */
const LETTER_REACH = { up: 1, down: 0.3 } as const;

/** The lines a text breaks into, or undefined if it takes too many. */
function _getLines({
  box,
  role,
}: Readonly<{ box: BatteryTextBox; role: ResolvedTypeStyle }>):
  | string[]
  | undefined {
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
  return measured.ok ? getTextLinesFromLayout(measured.value) : undefined;
}

/**
 * Where the lines of a text come to stand under one theme. The theme's line
 * height is kept as long as the lines fit their place. Lines that would run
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
  const { text, y, top, bottom, fontSize } = box;
  const lines = _getLines({ box, role });
  // Text that cannot be set is reported where it paints, not here.
  const gaps = (Math.max(1, lines?.length ?? 1) - 1) * fontSize;
  const wanted = role.lineHeight ?? LEAST_LINE_HEIGHT;
  const least = Math.min(wanted, LEAST_LINE_HEIGHT);
  const baseline = Math.max(y, top + LETTER_REACH.up * fontSize);
  const room = bottom - LETTER_REACH.down * fontSize - baseline;
  const lineHeight =
    gaps === 0 ? wanted : Math.min(wanted, Math.max(least, room / gaps));
  const lastBaseline = baseline + gaps * lineHeight;
  return {
    baseline,
    lineHeight,
    lastBaseline,
    lowest: lastBaseline + LETTER_REACH.down * fontSize,
    isFitting: lines !== undefined && room >= gaps * least,
    hasWholeWords: lines?.join(" ") === text.trim().split(/\s+/u).join(" "),
  };
}
