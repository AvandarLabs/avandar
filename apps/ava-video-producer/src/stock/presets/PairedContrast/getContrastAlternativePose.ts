import { Motion } from "../../../motion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** Frames the halves take to slide apart. */
const SEPARATE_FRAMES = 24;

/**
 * Resolves the panels' shared opacity and offsets for ContrastAlternative
 * and the criterion text they enclose.
 */
export function getContrastAlternativePose(
  frame: number,
  motion: VideoMotion,
): { opacity: number; leftSlide: number; rightSlide: number } {
  const separation = Motion.ramp({
    frame,
    at: 12,
    dur: motion.scale(SEPARATE_FRAMES),
    easing: motion.travel.easing,
  });
  return {
    opacity: separation,
    leftSlide: Motion.mix({ t: separation, from: 100, to: 0 }),
    rightSlide: Motion.mix({ t: separation, from: -100, to: 0 }),
  };
}
