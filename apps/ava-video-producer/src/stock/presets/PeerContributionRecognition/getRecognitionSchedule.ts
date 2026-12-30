import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last frame at rest and the frame a move lands on. */
export type Span = { from: number; to: number };

/** When something fades in, as `CueFadeIn` takes it. */
type FadeIn = { cue: number; last: number; step: "reveal" };

/** What appears, or changes its color, and when it stands by. */
export const RECOGNITION_CUES = {
  /** Both people, each with their name. */
  people: { cue: 12, last: 27, step: "reveal" },
  /** The chosen work answers the touch. */
  answer: { cue: 50, last: 58, step: "reveal" },
  /** The words of the colleague open. */
  words: { cue: 89, last: 103, step: "reveal" },
  /** The credit reaches the maker. */
  credit: { cue: 104, last: 114, step: "reveal" },
} as const satisfies Record<string, FadeIn>;

/** When the colleague's hand and eyes move. */
export type RecognitionSchedule = {
  /** The hand goes to the edge of the chosen work. */
  reach: Span;
  /** The hand goes back, and the eyes turn to the maker. */
  retract: Span;
};

/**
 * The moves under a theme's pace. Each starts on its own frame and takes at
 * most the frames kept for it, so the hand has left the work before the words
 * open.
 */
export function getRecognitionSchedule(
  motion: VideoMotion,
): RecognitionSchedule {
  const getSpan = ({ from, to }: Span): Span => {
    return { from, to: Math.min(to, from + motion.scale(to - from)) };
  };
  return {
    reach: getSpan({ from: 28, to: 50 }),
    retract: getSpan({ from: 69, to: 82 }),
  };
}
