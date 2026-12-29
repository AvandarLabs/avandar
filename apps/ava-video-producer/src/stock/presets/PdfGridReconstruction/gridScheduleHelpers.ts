import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getStepCue } from "../../primitives/CueFadeIn/getStepCue/getStepCue";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** When something fades in, as `CueFadeIn` takes it. */
type FadeIn = {
  /** The first frame it is seen on. */
  cue: number;
  /** The frame it stands by. */
  last: number;
  /** The step of the theme's motion it takes as long as. */
  step: "reveal";
};

/** The words of the page and the evidence between them. */
export const SETUP_CUE: FadeIn = { cue: 12, last: 27, step: "reveal" };
/** The head of the table. */
export const HEAD_CUE = 106;
/** The first row of the table, and from one row to the next. */
const ROWS = { cue: 107, frames: 9 };
/** The table is whole and nothing moves any more. */
export const SETTLED_CUE = 139;

/** Which way a division runs: between columns, or between rows. */
export type Division = "columns" | "rows";

/** When the divisions of each kind are traced, the last frame included. */
const TRACE = {
  columns: { cue: 31, end: 49 },
  rows: { cue: 50, end: 68 },
};
/** The most frames one division is traced in. */
const TRACE_FRAMES = 11;
/** The most frames a line takes from the page to the table. */
const LINK_FRAMES = 4;

/** The frame a row of the table is there on. */
export function getRowCue(rowIndex: number): number {
  return ROWS.cue + ROWS.frames * rowIndex;
}

type GetTraceProgressOptions = {
  frame: number;
  division: Division;
  index: number;
  numDivisions: number;
  motion: VideoMotion;
};

/** How far one of several divisions has been traced, from 0 to 1. */
export function getTraceProgress({
  frame,
  division,
  index,
  numDivisions,
  motion,
}: Readonly<GetTraceProgressOptions>): number {
  const { cue, end } = TRACE[division];
  const from = getStepCue({
    cue,
    end,
    index,
    numSteps: numDivisions,
    needed: TRACE_FRAMES,
    stagger: motion.stagger.list,
  });
  return getCueProgress({
    frame,
    cue: from,
    frames: Math.min(TRACE_FRAMES, motion.scale(TRACE_FRAMES)),
    last: end,
    easing: motion.travel.easing,
  });
}

/** How far a line has come from the page to what appeared on its cue. */
export function getLinkProgress({
  frame,
  cue,
  motion,
}: Readonly<{ frame: number; cue: number; motion: VideoMotion }>): number {
  return getCueProgress({
    frame,
    cue,
    frames: motion.scale(LINK_FRAMES),
    last: cue + LINK_FRAMES,
    easing: motion.travel.easing,
  });
}

/** How strongly a row still answers its cue, from 1 down to 0. */
export function getAnswerStrength({
  frame,
  cue,
  motion,
}: Readonly<{ frame: number; cue: number; motion: VideoMotion }>): number {
  const last = Math.min(cue + ROWS.frames, SETTLED_CUE);
  return frame < cue
    ? 0
    : 1 -
        getCueProgress({
          frame: frame - 1,
          cue,
          frames: last - cue - 1,
          last: last - 1,
          easing: motion.reveal.easing,
        });
}

/** How far the evidence has stepped back behind the table, from 0 to 1. */
export function getStepBack({
  frame,
  motion,
}: Readonly<{ frame: number; motion: VideoMotion }>): number {
  return getCueProgress({
    frame,
    cue: ROWS.cue,
    frames: motion.scale(SETTLED_CUE - ROWS.cue),
    last: SETTLED_CUE,
    easing: motion.travel.easing,
  });
}
