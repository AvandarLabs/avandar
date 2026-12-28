import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last frame at rest and the frame a move lands on. */
export type Span = { from: number; to: number };

/** One person's demonstration with their own tool. */
export type Demonstration = {
  /** The hand goes to the tool. */
  reach: Span;
  /** The hand folds the guide or lays the ruler down. */
  gesture: Span;
};

/** When the hands, the tools and the board move. */
export type ExchangeSchedule = {
  demonstrations: readonly [Demonstration, Demonstration];
  /** The first tool goes, and its owner takes the board by the grip. */
  putAway: Span;
  /** The board goes to the middle, where the other hand is waiting for it. */
  handOver: Span;
  /** The first hand lets go. */
  release: Span;
  /** The second hand takes the board home. */
  takeHome: Span;
};

/** The frame on which people and table appear. */
export const PEOPLE_CUE = 12;
/** The frames on which each topic is named and its tool is on the board. */
export const TOPIC_CUES = [35, 107] as const;
/** The frame on which the rows of who showed what appear. */
export const SUMMARY_CUE = 138;

/**
 * The exchange under a theme's pace. Every move starts on its own frame and
 * takes at most the frames that are kept for it, so a slow theme never moves
 * the board before both hands are on it, and both demonstrations always take
 * the same time.
 */
export function getExchangeSchedule(motion: VideoMotion): ExchangeSchedule {
  const getSpan = ({ from, to }: Span): Span => {
    return { from, to: Math.min(to, from + motion.scale(to - from)) };
  };
  const getDemonstration = (cue: number): Demonstration => {
    return {
      reach: getSpan({ from: cue, to: cue + 10 }),
      gesture: getSpan({ from: cue + 10, to: cue + 30 }),
    };
  };
  return {
    demonstrations: [
      getDemonstration(TOPIC_CUES[0]),
      getDemonstration(TOPIC_CUES[1]),
    ],
    putAway: getSpan({ from: 73, to: 82 }),
    handOver: getSpan({ from: 83, to: 92 }),
    release: getSpan({ from: 94, to: 104 }),
    takeHome: getSpan({ from: 94, to: 103 }),
  };
}
