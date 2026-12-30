import { FEET, NAME } from "./shopLayout.constants";

/** What the shelf has to have room for: its printed names and counts. */
export type ShelfPrint = {
  /** How many lines each name takes. */
  numNameLines: number[];
  /** From one of these lines to the next. */
  advance: number;
  /** The type size of the counts. */
  countSize: number;
};

/** The heights of a shelf's boards, and of the print under each of them. */
export type ShelfRows = {
  /** The board over the first row, then the board under each row. */
  boards: number[];
  /** From a board down to the first baselines under it. */
  nameBaseline: number;
  countBaseline: number;
};

/** From a board up to where the place of a unit on it ends. */
export const ROOM_FOR_UNIT = 42;

/** How high a printed digit is, per size of type. */
const DIGIT_HEIGHT = 0.74;
/** Free space under a board, and under the last line of a name. */
const CLEARANCE = { above: 5, below: 4 } as const;
/** The highest a shelf may reach. */
const SHELF_TOP = 16;
/** By number of rows, how high the lowest board stands over the floor. */
const LOWEST_BOARDS = [52, 24, 12] as const;
/** By number of rows, their distance when no print asks for more. */
const ROW_PITCHES = [80, 80, 72] as const;

/** Spaces the rows so that names and counts stand clear over their goods. */
export function getShelfRows({
  numNameLines,
  advance,
  countSize,
}: Readonly<ShelfPrint>): ShelfRows {
  const numRows = numNameLines.length;
  const lowest = FEET - LOWEST_BOARDS[numRows - 1];
  const mostPitch = (lowest - SHELF_TOP) / numRows;
  const underPrint = CLEARANCE.below + ROOM_FOR_UNIT;
  const lowerLines = (Math.max(...numNameLines) - 1) * advance;
  const countBaseline = CLEARANCE.above + countSize * DIGIT_HEIGHT;
  const nameBaseline = CLEARANCE.above + NAME.height;
  const getLeastPitch = (firstNameLine: number): number => {
    return Math.max(firstNameLine + lowerLines, countBaseline) + underPrint;
  };
  // A name shares its count's line, or in very large type starts above it.
  const shared = Math.max(countBaseline, nameBaseline);
  const isShared = getLeastPitch(shared) <= mostPitch;
  const firstNameLine = isShared ? shared : nameBaseline;
  const pitch = Math.min(
    mostPitch,
    Math.max(ROW_PITCHES[numRows - 1], getLeastPitch(firstNameLine)),
  );
  return {
    boards: Array.from({ length: numRows + 1 }, (_, index) => {
      return lowest - (numRows - index) * pitch;
    }),
    nameBaseline: firstNameLine,
    // A count higher than its whole row still stands on its own goods.
    countBaseline: isShared
      ? shared
      : Math.min(countBaseline, pitch - underPrint),
  };
}
