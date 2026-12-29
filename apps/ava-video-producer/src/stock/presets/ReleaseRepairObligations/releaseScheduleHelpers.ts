import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last frame at rest and the frame a move lands on. */
export type Span = { from: number; to: number };

/** When something fades in, as `CueFadeIn` takes it. */
export type FadeIn = { cue: number; last: number; step: "reveal" };

function _getFadeIn([cue, last]: readonly [number, number]): FadeIn {
  return { cue, last, step: "reveal" };
}

/** The page, the recipient's place and the heading of the list. */
export const SETUP_CUE: FadeIn = _getFadeIn([12, 27]);
/** Whether the page may go. */
export const DECISION_CUE: FadeIn = _getFadeIn([82, 94]);

function _getSpan([from, to]: readonly [number, number]): Span {
  return { from, to };
}

/** The frame the first line is traced from, and from one line to the next. */
const FIRST_LINE = { cue: 36, stagger: 5, frames: 10 };

/** The page has arrived, and its marks and rows answer each other. */
export const ANSWER: Span = _getSpan([141, 147]);

/** When a point's line grows, by its place in the list. */
export function getLineSpan(index: number): Span {
  const from = FIRST_LINE.cue + FIRST_LINE.stagger * index;
  return { from, to: from + FIRST_LINE.frames };
}

/** A row comes as its line reaches it, and all rows are there by f65. */
export function getRowCue(index: number): FadeIn {
  const cue = getLineSpan(index).to - 3;
  return _getFadeIn([cue, cue + 7]);
}

/**
 * The moves under a theme's pace. Each starts on its own frame and takes at
 * most the frames kept for it, so the lines have gone when the page sets out.
 */
export function getReleaseSchedule(motion: VideoMotion): {
  linesExit: Span;
  travel: Span;
} {
  const getSpan = ({ from, to }: Span): Span => {
    return { from, to: Math.min(to, from + motion.scale(to - from)) };
  };
  return {
    linesExit: getSpan({ from: 94.75, to: 106 }),
    travel: getSpan({ from: 107, to: 139 }),
  };
}
