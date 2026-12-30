import { getSteadyProgress } from "../../../stock/primitives/getSteadyProgress/getSteadyProgress";

/** The least a fade shows on its cue, so that a label can be read there. */
const LEAST_OPACITY = 0.4;

/**
 * How opaque something is that fades in on a frame of the plan, from 0 to 1.
 * It is not there before that frame and already shows on it, so the fade
 * counts from the frame before. A theme may name a curve that hardly gets
 * going, such as one that backs off first. The fade then rises evenly from
 * `LEAST_OPACITY` until the curve overtakes it.
 */
export function getOpacityFromCue({
  frame,
  at,
  durationInFrames,
  easing,
}: Readonly<{
  frame: number;
  /** The first frame it shows on. */
  at: number;
  durationInFrames: number;
  /** The theme's own curve for the fade. */
  easing: (progress: number) => number;
}>): number {
  if (frame < at) {
    return 0;
  }
  const fade = { frame, from: at - 1, to: at - 1 + durationInFrames };
  const even = getSteadyProgress({
    ...fade,
    easing: (progress) => {
      return progress;
    },
  });
  return Math.max(
    getSteadyProgress({ ...fade, easing }),
    LEAST_OPACITY + (1 - LEAST_OPACITY) * even,
  );
}
