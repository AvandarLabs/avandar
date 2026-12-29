type Options = {
  frame: number;
  at: number;
  until: number;
  /** Frames on which it is only partly there, at each end. */
  entry: number;
  exit: number;
};

/**
 * How much of a still picture, or of the mark that comes with it, is there on
 * a frame, from 0 to 1. It is not there before `at`, shows on it, is complete
 * from `at + entry` until `exit` frames are left, and is gone on `until`.
 *
 * Both fades are even, whatever curve a theme sets. A spotlight's scrim covers
 * the whole film, so a curve that starts fast would darken it at once, which
 * reads as a flash and fails the render's frame gate.
 */
export function getStillOpacity({
  frame,
  at,
  until,
  entry,
  exit,
}: Readonly<Options>): number {
  const arrived = (frame - at + 1) / (entry + 1);
  const left = (until - frame) / (exit + 1);
  return frame < at ? 0 : Math.max(0, Math.min(1, arrived, left));
}
