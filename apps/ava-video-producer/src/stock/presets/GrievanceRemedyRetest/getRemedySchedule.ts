import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The first frame and the last of something that moves. */
export type Span = { from: number; to: number };

/** One reach to the object: there, the work on it, and back. */
export type Reach = { reach: Span; work: Span; back: Span };

/** When each hand moves, and with it whatever the hand holds. */
export type RemedySchedule = {
  /** The first press on the handle or the switch. */
  firstTry: Reach;
  /** The complaint goes to its slot, and the hand comes back. */
  complaint: { put: Span; back: Span };
  repair: {
    /** To the old part. */
    reach: Span;
    /** The old part goes into the bag. */
    remove: Span;
    /** The new part goes to its place. */
    place: Span;
    back: Span;
  };
  /** The same press again, with the result while the hand is there. */
  secondTry: Reach;
  /** The hand that goes with an answer. */
  answer: Span;
};

/**
 * The remedy in the order it happens, under a theme's pace. Every move starts
 * on its own frame and takes at most the frames up to the next one, so a slow
 * theme never makes one hand late for the next step. A third number is the
 * latest frame for a move that nothing waits for on its usual last one.
 */
export function getRemedySchedule(motion: VideoMotion): RemedySchedule {
  const getSpan = ([from, to, last = to]: readonly [
    from: number,
    to: number,
    last?: number,
  ]): Span => {
    return { from, to: Math.min(last, from + motion.scale(to - from)) };
  };
  return {
    firstTry: {
      reach: getSpan([12, 18]),
      work: getSpan([18, 26]),
      back: getSpan([26, 31, 32]),
    },
    complaint: { put: getSpan([24, 32]), back: getSpan([32, 38, 41]) },
    repair: {
      reach: getSpan([42, 49]),
      remove: getSpan([49, 57]),
      place: getSpan([59, 69]),
      back: getSpan([71, 78, 79]),
    },
    secondTry: {
      reach: getSpan([88, 97]),
      work: getSpan([98, 108]),
      back: getSpan([108, 116, 119]),
    },
    answer: getSpan([120, 127, 134]),
  };
}
