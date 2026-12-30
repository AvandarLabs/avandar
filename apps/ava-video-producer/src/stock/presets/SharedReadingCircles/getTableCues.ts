import type { Input } from "./SharedReadingCircles.schema";

/**
 * The frames on which something changes. They are the same in every theme: a
 * theme's tempo changes how long chairs move, never when a book arrives.
 */
export const READING_CUES = {
  /** The first readers set out for the shelf, or reach for their book. */
  setOut: 24,
  /** All books leave the front shelf together. */
  front: { reach: 40, lift: 44, landed: 94, opened: 108, turn: 116 },
  /**
   * Books leave the side shelf one after the other. The frames of a reader
   * count from the start of their turn.
   */
  side: {
    step: 18,
    lift: 4,
    risen: 10,
    travel: 9,
    lower: 19,
    arrived: 20,
    landed: 27,
    opening: 104,
    opened: 118,
    turn: 126,
  },
  /** The chairs move up, except for those of readers at the side shelf. */
  chairs: 44,
  /** How long a hand takes back from a book. */
  release: 4,
  /** How long a page turns. */
  pageTurn: 16,
} as const;

/** When the book of one table leaves the shelf, lands, opens, and turns. */
export type TableCues = {
  /** A hand sets out for the book. */
  reach: number;
  lift: number;
  /** The book is down and its reader seated. The hand lets go from here on. */
  landed: number;
  opening: number;
  /** The book is open: its readers and their count can be named. */
  opened: number;
  /** The page starts to turn, and its passage is named. */
  turn: number;
  turned: number;
};

/** The cues of a table. Nothing opens before its own book has landed. */
export function getTableCues({
  shelf,
  groupIndex,
}: Readonly<{
  shelf: Input["startingShelf"];
  groupIndex: number;
}>): TableCues {
  const { front, pageTurn, setOut, side } = READING_CUES;
  if (shelf === "front") {
    return {
      ...front,
      opening: front.landed,
      turned: front.turn + pageTurn,
    };
  }
  const reach = setOut + groupIndex * side.step;
  const landed = reach + side.landed;
  return {
    reach,
    lift: reach + side.lift,
    landed,
    opening: Math.max(side.opening, landed),
    opened: side.opened,
    turn: side.turn,
    turned: side.turn + pageTurn,
  };
}
