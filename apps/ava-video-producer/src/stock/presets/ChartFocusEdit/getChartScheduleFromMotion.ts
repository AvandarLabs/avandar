import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A stretch of the clip, from its first changed frame to its last. */
export type ChartStep = { cue: number; end: number };

/** When each step of the chart happens, in frames of the clip. */
export type ChartSchedule = {
  /** One step for each row, from the top. */
  rows: ChartStep[];
  /** Names and numbers move to their bars. */
  move: ChartStep;
  /** The other bars soften. */
  focus: ChartStep;
  /** The second heading and the pointer fade in. */
  arrival: ChartStep;
  /** The guide fades in as the names leave their lane. */
  guide: ChartStep;
};

/** The first row's cue, and the frame that every row is there on. */
const ROWS = { cue: 12, ready: 36 };
/** The names' cue, after there was time to read the whole chart. */
const MOVE_CUE = 46;
/** How long each step takes at the theme's tempo, and at most. */
const LENGTHS = {
  row: { most: 15 },
  move: { frames: 27, most: 36 },
  focus: { frames: 34, most: 44 },
  arrival: { most: 12 },
};

/** A duration of the theme, or 0 when its tempo and stagger leave none. */
function _getCapped({
  frames,
  most,
}: Readonly<{ frames: number; most: number }>): number {
  return Number.isNaN(frames) ? 0 : Math.max(0, Math.min(frames, most));
}

/** A step that shows on its cue and is over a number of frames later. */
function _makeStep({
  cue,
  length,
}: Readonly<{ cue: number; length: number }>): ChartStep {
  // The frame before the cue is the last one at rest.
  return { cue, end: cue - 1 + length };
}

/**
 * The schedule of `ChartFocusEdit` at a theme's tempo. The bars only soften
 * once the names and numbers have landed. A slow theme's steps are cut short
 * so that the finished chart can still be read before the longest loop fade.
 */
export function getChartScheduleFromMotion({
  motion,
  numRows,
}: Readonly<{ motion: VideoMotion; numRows: number }>): ChartSchedule {
  const row = _getCapped({
    frames: motion.reveal.duration,
    most: LENGTHS.row.most,
  });
  const stagger = _getCapped({
    frames: motion.stagger.list,
    most: (ROWS.ready - ROWS.cue - row) / Math.max(1, numRows - 1),
  });
  const { move, focus, arrival } = LENGTHS;
  const moveStep = _makeStep({
    cue: MOVE_CUE,
    length: _getCapped({ frames: motion.scale(move.frames), most: move.most }),
  });
  const fade = _getCapped({ frames: motion.whip, most: arrival.most });
  const focusCue = moveStep.end + 1;
  return {
    rows: Array.from({ length: numRows }, (_, index) => {
      return _makeStep({ cue: ROWS.cue + index * stagger, length: row });
    }),
    move: moveStep,
    focus: _makeStep({
      cue: focusCue,
      length: _getCapped({
        frames: motion.scale(focus.frames),
        most: focus.most,
      }),
    }),
    arrival: _makeStep({ cue: focusCue, length: fade }),
    guide: _makeStep({ cue: MOVE_CUE, length: fade }),
  };
}
