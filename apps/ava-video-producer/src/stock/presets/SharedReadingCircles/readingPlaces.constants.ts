import type { Input } from "./SharedReadingCircles.schema";

type Point = { x: number; y: number };
type Shelf = Input["startingShelf"];

/** Where everything is, in units of the stage. */
export const READING_PLACES = {
  /** A round table, as it looks from the front. */
  table: { y: 318, radiusX: 94, radiusY: 48 },
  /** Seats, from the middle of their table. Chairs start farther away. */
  seat: { offsetX: 60, upper: 253, lower: 383, upperBack: 243, lowerBack: 388 },
  /** The height at which books are carried, and at which their readers walk. */
  lane: { reader: 188, book: 198 },
  /** The boards stand under the books. */
  shelf: { board: 22, sideX: 100, sideY: 203, sideStep: 55, readerX: 40 },
  /** A closed and an open book, from their middle. */
  book: { closed: 22, open: 40, height: 19 },
  /** The hand on the edge of a closed book, above its middle. */
  grip: 12,
} as const;

/** How far apart tables stand, by their number, and where their middle is. */
const TABLES: Record<Shelf, { middle: number; steps: readonly number[] }> = {
  front: { middle: 480, steps: [0, 0, 320, 300, 235] },
  side: { middle: 540, steps: [0, 0, 320, 270, 200] },
};
/** The widest column of words under a table. */
const WIDEST_COLUMN = 280;
const COLUMN_GAP = 20;

/** The middle of a table. A table without neighbors is in the middle. */
export function getTableX({
  shelf,
  numTables,
  groupIndex,
}: Readonly<{
  shelf: Shelf;
  numTables: number;
  groupIndex: number;
}>): number {
  const { middle, steps } = TABLES[shelf];
  return numTables === 1
    ? 480
    : middle + (groupIndex - (numTables - 1) / 2) * steps[numTables];
}

/** The room that each table has for its words. */
export function getColumnWidth({
  shelf,
  numTables,
}: Readonly<{ shelf: Shelf; numTables: number }>): number {
  return numTables === 1
    ? WIDEST_COLUMN
    : Math.min(WIDEST_COLUMN, TABLES[shelf].steps[numTables] - COLUMN_GAP);
}

/** Left of the middle of a table, between the count and the readers. */
const GROUP_LINE = { split: -20, halfGap: 8, margin: 3 };

/** Where the count ends and the readers start, from the middle of a table. */
export function getGroupLine(
  options: Readonly<{ shelf: Shelf; numTables: number }>,
): Record<"count" | "readers", { x: number; width: number }> {
  const { halfGap, margin, split } = GROUP_LINE;
  const half = (getColumnWidth(options) + COLUMN_GAP) / 2 - margin;
  const [end, start] = [split - halfGap, split + halfGap];
  return {
    count: { x: end, width: half + end },
    readers: { x: start, width: half - start },
  };
}

/** The place of a book on the shelf it starts from. */
export function getShelfPlace({
  shelf,
  tableX,
  groupIndex,
}: Readonly<{ shelf: Shelf; tableX: number; groupIndex: number }>): Point {
  const { lane, shelf: places } = READING_PLACES;
  return shelf === "front"
    ? { x: tableX, y: lane.book }
    : {
        x: places.sideX,
        y: places.sideY + groupIndex * places.sideStep,
      };
}

/**
 * The side of the table on which a group's first reader sits, who fetches the
 * book: 1 for the right one. It is the side they come from.
 */
export function getCarrierSide(shelf: Shelf): 1 | -1 {
  return shelf === "front" ? 1 : -1;
}

/** A seat at its table, and where its chair waits. */
export function getSeat({
  shelf,
  tableX,
  memberIndex,
}: Readonly<{ shelf: Shelf; tableX: number; memberIndex: number }>): Point & {
  backY: number;
} {
  const { offsetX, upper, lower, upperBack, lowerBack } = READING_PLACES.seat;
  const side = getCarrierSide(shelf) * (memberIndex % 2 === 0 ? 1 : -1);
  return {
    x: tableX + side * offsetX,
    y: memberIndex < 2 ? upper : lower,
    backY: memberIndex < 2 ? upperBack : lowerBack,
  };
}
