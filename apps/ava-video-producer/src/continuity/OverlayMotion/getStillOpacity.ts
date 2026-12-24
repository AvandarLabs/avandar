import { getSteadyProgress } from "../../stock/primitives/getSteadyProgress/getSteadyProgress";

type Options = {
  frame: number;
  at: number;
  until: number;
  /** Frames on which it is only partly there, at each end. */
  entry: number;
  exit: number;
  easing: (progress: number) => number;
};

/** An even fade, for a theme curve that hardly gets going. */
function _getEvenProgress(progress: number): number {
  return progress;
}

/**
 * How much of a still picture, or of the mark that comes with it, is there on
 * a frame, from 0 to 1. It is not there before `at`, shows on it, is complete
 * from `at + entry` until `exit` frames are left, and is gone on `until`. The
 * theme's own curve shapes both fades, but it cannot hold the picture back
 * behind an even fade in.
 */
export function getStillOpacity({
  frame,
  at,
  until,
  entry,
  exit,
  easing,
}: Readonly<Options>): number {
  if (frame < at) {
    return 0;
  }
  const arrival = { frame, from: at - 1, to: at + entry };
  const departure = { frame, from: until - exit - 1, to: until };
  return (
    Math.max(
      getSteadyProgress({ ...arrival, easing }),
      getSteadyProgress({ ...arrival, easing: _getEvenProgress }),
    ) *
    (1 - getSteadyProgress({ ...departure, easing }))
  );
}
