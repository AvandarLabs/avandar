import { interpolateFiniteRange } from "../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./LinkedParameterRehearsal.schema";

/** The last frame at rest and the first one settled again, for each move. */
const ADVANCE = { start: 36, end: 84 };
const RETURN = { start: 102, end: 144 };
/** The rings and pointers grow, stand and shrink back between the moves. */
const STRESS = { start: 85, full: 90, falling: 96, end: 101 };
/** Frames a phase title takes to fade, at most. */
const TITLE_FRAMES = 6;

/** What the source and everything tied to it does on a frame. */
export type RehearsalState = {
  /** The raw value of the source. */
  value: number;
  isMoving: boolean;
  /** Whether the source has left its baseline and is not yet back. */
  isAway: boolean;
  /** How much the baseline rings and pointers stand out, from 0 to 1. */
  stress: number;
};

/** How far the source is on its way to the trial, never less or more. */
function _getTravelProgress({
  frame,
  motion: {
    travel: { easing },
  },
}: Readonly<{ frame: number; motion: VideoMotion }>): number {
  const { start: from, end: to } = frame > RETURN.start ? RETURN : ADVANCE;
  const progress = getSteadyProgress({ frame, from, to, easing });
  return frame > RETURN.start ? 1 - progress : progress;
}

function _getStress({
  frame,
  motion: {
    reveal: { easing },
  },
}: Readonly<{ frame: number; motion: VideoMotion }>): number {
  const rise = { frame, from: STRESS.start, to: STRESS.full, easing };
  const fall = { frame, from: STRESS.falling, to: STRESS.end, easing };
  return getSteadyProgress(rise) - getSteadyProgress(fall);
}

/** The source's value on one frame, and whether it is on its way. */
export type SourceValue = Pick<RehearsalState, "value" | "isMoving">;

/** The raw value of the source, exact at both ends of each move. */
function _getSourceValue({
  frame,
  input: { source },
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: VideoMotion;
}>): SourceValue {
  return {
    value: interpolateFiniteRange({
      from: source.baseline,
      to: source.trial,
      progress: _getTravelProgress({ frame, motion }),
    }),
    isMoving: [ADVANCE, RETURN].some(({ start, end }) => {
      return frame > start && frame < end;
    }),
  };
}

/** Every value the source shows on whole frames, resting ones included. */
export function getSourceValuesFromInput({
  input,
  motion,
}: Readonly<{ input: Input; motion: VideoMotion }>): SourceValue[] {
  return Array.from(
    { length: RETURN.end - ADVANCE.start + 1 },
    (_unused, index) => {
      return _getSourceValue({ frame: ADVANCE.start + index, input, motion });
    },
  );
}

/**
 * The source goes to its authored trial and returns to the exact baseline.
 * Drawing and measuring both read the values from here.
 */
export function getRehearsalStateFromInputAndFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: VideoMotion;
}>): RehearsalState {
  return {
    ..._getSourceValue({ frame, input, motion }),
    isAway: frame > ADVANCE.start && frame < RETURN.end,
    stress: _getStress({ frame, motion }),
  };
}

/** The source comes in first, then the outputs, all still by the last cue. */
const INTRO = { cue: 12, ready: 34, frames: 14, mostFrames: 18, step: 3 };

/** How far a row has faded in, the source being row 0. */
export function getRowOpacityFromFrame({
  frame,
  row,
  numRows,
  motion,
}: Readonly<{
  frame: number;
  row: number;
  numRows: number;
  motion: VideoMotion;
}>): number {
  const frames = Math.min(motion.scale(INTRO.frames), INTRO.mostFrames);
  const step = Math.min(
    // A theme with neither tempo nor stagger gives no number at all here.
    motion.scaleStagger(INTRO.step) || 0,
    (INTRO.ready - INTRO.cue - frames) / (numRows - 1),
  );
  const from = INTRO.cue + row * step;
  return getSteadyProgress({
    frame,
    from,
    to: from + frames,
    easing: motion.reveal.easing,
  });
}

/** The title of a phase, and how far it has faded in. */
export type PhaseTitle = { phase: keyof Input["phaseLabels"]; opacity: number };

/**
 * The title on a frame. The trial has one from its first moving frame to the
 * end of its hold, and the return has none until everything is back.
 */
export function getPhaseTitleFromFrame({
  frame,
  motion,
}: Readonly<{
  frame: number;
  motion: VideoMotion;
}>): PhaseTitle | undefined {
  const frames = Math.min(motion.scale(TITLE_FRAMES), TITLE_FRAMES);
  const getFade = (cue: number) => {
    return getSteadyProgress({
      frame,
      from: cue,
      to: cue + frames,
      easing: motion.reveal.easing,
    });
  };
  if (frame <= ADVANCE.start) {
    return { phase: "baseline", opacity: 1 };
  }
  if (frame >= RETURN.end) {
    return { phase: "restored", opacity: getFade(RETURN.end - 1) };
  }
  const left = getFade(RETURN.start);
  return left === 1
    ? undefined
    : { phase: "trial", opacity: getFade(ADVANCE.start) - left };
}
