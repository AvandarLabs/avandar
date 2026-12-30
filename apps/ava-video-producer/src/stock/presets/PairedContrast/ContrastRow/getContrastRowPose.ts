import { Motion } from "../../../../motion";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/**
 * Longest row entrance, so the third staggered row still settles by f83:
 * the window opens at f36 and two authored staggers take 24 frames.
 */
const MAX_ENTRANCE_FRAMES = 23;

/** Shares the row entrance between its SVG transform and criterion fit. */
export function getContrastRowPose(
  frame: number,
  stagger: number,
  motion: VideoMotion,
): { entrance: number; rise: number } {
  const entrance = Motion.ramp({
    frame,
    at: 36 + stagger,
    dur: Math.min(motion.hero, MAX_ENTRANCE_FRAMES),
    easing: motion.entrance.easing,
  });
  return { entrance, rise: Motion.mix({ t: entrance, from: 10, to: 0 }) };
}
