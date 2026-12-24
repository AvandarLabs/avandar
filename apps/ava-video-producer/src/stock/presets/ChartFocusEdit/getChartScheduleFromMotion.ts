import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A stretch of the clip, from its first changed frame to its last. */
export type ChartStep = { cue: number; end: number };

/** When each step of the chart happens, in frames of the clip. */
export type ChartSchedule = {
  /** The first frame of the bars, names and numbers. */
  openingCue: number;
  /** Names and numbers move to their bars. */
  move: ChartStep;
  /** The other bars soften, and the second heading and the pointer show. */
  focus: ChartStep;
};

const OPENING_CUE = 12;
/** The names' cue, after there was time to read the whole chart. */
const MOVE_CUE = 46;
/** How long each step takes at the theme's tempo, and at most. */
const LENGTHS = {
  move: { frames: 27, most: 36 },
  focus: { frames: 34, most: 44 },
};

/** A step that shows on its cue and is over a number of frames later. */
function _makeStep({
  cue,
  length: { frames, most },
  motion,
}: Readonly<{
  cue: number;
  length: { frames: number; most: number };
  motion: VideoMotion;
}>): ChartStep {
  // The frame before the cue is the last one at rest.
  return { cue, end: cue - 1 + Math.min(motion.scale(frames), most) };
}

/**
 * The schedule of `ChartFocusEdit` at a theme's tempo. The bars only soften
 * once the names and numbers have landed. A slow theme's steps are cut short
 * so that the finished chart can still be read before the longest loop fade.
 */
export function getChartScheduleFromMotion(motion: VideoMotion): ChartSchedule {
  const move = _makeStep({ cue: MOVE_CUE, length: LENGTHS.move, motion });
  return {
    openingCue: OPENING_CUE,
    move,
    focus: _makeStep({ cue: move.end + 1, length: LENGTHS.focus, motion }),
  };
}
