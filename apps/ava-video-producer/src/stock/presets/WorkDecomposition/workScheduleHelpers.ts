import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** Every cue of the partition. */
export type WorkSchedule = {
  /** Each cut's last frame unstarted and its first frame complete, in order. */
  cuts: ReadonlyArray<{ start: number; end: number }>;
  /** The last frame the pieces touch, and the first they stand apart. */
  gutters: { start: number; end: number };
  /** The first name's cue, the step to each next one, and its fade. */
  names: { start: number; step: number; frames: number };
};

/** The cuts share these frames. Two cuts leave the last ones for looking. */
const CUTS = { start: 38, end: 79 };
const TWO_CUT_ENDS = [55, 73];
/** The gutters open from here, however few cuts there were. */
const GUTTERS = { start: 80, frames: 16 };
/** Every name stands by this frame. */
const NAMED = 110;
const NAME = { step: 2, leastFrames: 6 };

function _getCutEnds(numCuts: number): number[] {
  return numCuts === TWO_CUT_ENDS.length
    ? TWO_CUT_ENDS
    : Array.from({ length: numCuts }, (_, index) => {
        const share = (index + 1) / numCuts;
        return CUTS.start + Math.round((CUTS.end - CUTS.start) * share);
      });
}

/**
 * The one schedule of a partition. A cut starts on the frame its parent cut
 * is complete, the gutters open after the last cut, and names follow the
 * gutters, whatever tempo or stagger a theme sets.
 */
export function getWorkSchedule({
  numItems,
  motion,
}: Readonly<{ numItems: number; motion: VideoMotion }>): WorkSchedule {
  const ends = _getCutEnds(numItems - 1);
  const opened =
    GUTTERS.start + Math.min(motion.scale(GUTTERS.frames), GUTTERS.frames);
  const room = NAMED - opened;
  const step = Math.min(
    // A theme with neither tempo nor stagger gives no number at all here.
    motion.scaleStagger(NAME.step) || 0,
    (room - NAME.leastFrames) / (numItems - 1),
  );
  return {
    cuts: ends.map((end, index) => {
      return { start: index === 0 ? CUTS.start : ends[index - 1], end };
    }),
    gutters: { start: GUTTERS.start, end: opened },
    names: {
      start: opened,
      step,
      frames: Math.min(motion.reveal.duration, room - step * (numItems - 1)),
    },
  };
}

/** How far the pieces have moved apart, from 0 to 1. */
export function getSeparationFromSchedule({
  frame,
  schedule: { gutters },
  motion,
}: Readonly<{
  frame: number;
  schedule: WorkSchedule;
  motion: VideoMotion;
}>): number {
  return getSteadyProgress({
    frame,
    from: gutters.start,
    to: gutters.end,
    easing: motion.reveal.easing,
  });
}

/** How far the name of an item, or the one before them all, has faded in. */
export function getNameOpacityFromSchedule({
  frame,
  index,
  schedule: { names },
  motion,
}: Readonly<{
  frame: number;
  index: number;
  schedule: WorkSchedule;
  motion: VideoMotion;
}>): number {
  const from = names.start + index * names.step;
  return getSteadyProgress({
    frame,
    from,
    to: from + names.frames,
    easing: motion.reveal.easing,
  });
}
