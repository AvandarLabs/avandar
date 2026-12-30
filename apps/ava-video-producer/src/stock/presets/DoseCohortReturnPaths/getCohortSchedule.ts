import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The cues of one person at one visit. */
export type RowCues = {
  /** The last frame at the visit before. */
  departure: number;
  /** The first frame there, which shows the outcome. */
  arrival: number;
};

/** The cues of one visit. */
export type ColumnCues = {
  /** One for each person, from the top row down. */
  rows: readonly RowCues[];
  /** The last frame without the fraction, and the first one with all of it. */
  fraction: { start: number; end: number };
  /** The last frame before the next visit. */
  end: number;
};

/** The first and last frame of each visit's column. */
const UP_TO_THREE_VISITS = [
  { start: 30, end: 53 },
  { start: 54, end: 81 },
  { start: 82, end: 113 },
];
const FOUR_VISITS = [
  { start: 30, end: 51 },
  { start: 52, end: 73 },
  { start: 74, end: 95 },
  { start: 96, end: 117 },
];
/** The last row sets out at most this long after the first one. */
const MOST_OFFSET = 7;
const TRAVEL_FRAMES = 12;
/** The fraction follows the last outcome, and stands before the next visit. */
const FRACTION = { delay: 0.5, frames: 2 };

/**
 * The one schedule of the cohort. Everyone goes through a visit in row order,
 * its fraction follows the last outcome, and only then the next visit opens.
 * No tempo or stagger of a theme makes a column longer than its window.
 */
export function getCohortSchedule({
  numVisits,
  numPeople,
  motion,
}: Readonly<{
  numVisits: number;
  numPeople: number;
  motion: VideoMotion;
}>): ColumnCues[] {
  const windows = numVisits > 3 ? FOUR_VISITS : UP_TO_THREE_VISITS;
  const travel = Math.min(motion.scale(TRAVEL_FRAMES), TRAVEL_FRAMES);
  const step = Math.min(
    // A theme with neither tempo nor stagger gives no number at all here.
    motion.scaleStagger(1) || 0,
    MOST_OFFSET / (numPeople - 1),
  );
  return windows.slice(0, numVisits).map(({ start, end }) => {
    const rows = Array.from({ length: numPeople }, (_unused, row) => {
      const departure = start + row * step;
      return { departure, arrival: departure + travel };
    });
    const resolved = rows[rows.length - 1].arrival;
    return {
      rows,
      fraction: {
        start: resolved + FRACTION.delay,
        end: resolved + FRACTION.frames,
      },
      end,
    };
  });
}
