import type { Input } from "./FilterSubscriptionScope.schema";

/** The stage between its margins, which all views share. */
export const SUBSCRIPTION_STAGE = {
  /** The left margin. */
  left: 48,
  /** From there to the right margin. */
  width: 864,
} as const;

/** The one filter, fixed in the middle over the line. */
export const SUBSCRIPTION_PILL = {
  /** Its left edge. */
  left: 355,
  /** Its upper edge. */
  top: 77,
  /** From its left edge to its right one. */
  width: 250,
  /** From its upper edge to its lower one. */
  height: 30,
} as const;

/** The height of the line that leads from the filter to the views. */
export const SUBSCRIPTION_RAIL_Y = 121;

/** What all views have in common, from their own upper edge down. */
export const SUBSCRIPTION_PANEL = {
  /** The upper edge of every view. */
  top: 145,
  /** From an edge to the words. */
  inset: 12,
  /** The view's name, on up to three lines. */
  name: { y: 20, bottom: 60 },
  /** The name of the values: right over them, or on several lines. */
  valueName: {
    short: { y: 92, bottom: 105 },
    long: { y: 70, bottom: 105 },
  },
  /** The first baseline of the first row. */
  rows: 118,
  /** From the left edge to the words of a row. */
  words: 32,
  /** From the last row to the line over the totals. */
  rowsEnd: -15,
  /** The sum, from the line over the totals down. */
  sum: { y: 20, bottom: 56 },
  /** The number of rows, from the same line down. */
  count: { y: 67, bottom: 103 },
  /** From that line to the lower edge. */
  totals: 108,
  /** The mark of a row that is out, and the room it keeps from words. */
  mark: { size: 12, room: 8 },
} as const;

/** The room between two views. */
const GAP = 18;
/** The room all rows share, and the most one of them takes. */
const ROWS = { height: 240, most: 64 };

/** One view's place, and those of its rows and totals. */
export type SubscriptionPlace = {
  left: number;
  width: number;
  height: number;
  /** From one row to the next. */
  pitch: number;
  /** The first baseline of the first row. */
  rowsTop: number;
  /** The line over the totals. */
  totalsTop: number;
};

/** Where one of the views stands. Fewer rows are set further apart. */
export function getSubscriptionPlace({
  input: { records, views },
  index,
}: Readonly<{ input: Input; index: number }>): SubscriptionPlace {
  const { left, width } = SUBSCRIPTION_STAGE;
  const { top, rows, rowsEnd, totals } = SUBSCRIPTION_PANEL;
  const step = (width + GAP) / views.length;
  const pitch = Math.min(ROWS.most, ROWS.height / records.length);
  const untilTotals = rows + records.length * pitch + rowsEnd;
  return {
    left: left + index * step,
    width: step - GAP,
    height: untilTotals + totals,
    pitch,
    rowsTop: top + rows,
    totalsTop: top + untilTotals,
  };
}

/** The middle of a view's upper edge, where its end of the line is. */
export function getSubscriptionEndX(
  place: Readonly<SubscriptionPlace>,
): number {
  return place.left + place.width / 2;
}
