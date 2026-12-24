import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";

/** How long before its cue a fade sets out, so that the cue frame shows it. */
const LEAD = 0.25;

type GetPickerCueProgressOptions = {
  frame: number;
  cue: number;
  /** How long it takes, already scaled by the theme's tempo. */
  frames: number;
  /** The frame it is complete on at the latest. */
  last: number;
  easing: (progress: number) => number;
};

/**
 * Progress from 0 to 1 of something that answers a cue. Nothing shows a
 * quarter frame before the cue, the cue frame itself already shows a first
 * trace, and it is complete by `last` whatever tempo and curve a theme names.
 */
export function getPickerCueProgress({
  frame,
  cue,
  frames,
  last,
  easing,
}: Readonly<GetPickerCueProgressOptions>): number {
  return getSteadyProgress({
    frame,
    from: cue - LEAD,
    to: Math.min(cue + frames, last),
    easing,
  });
}
