import { Motion } from "../../../../motion";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** Shares the row entrance between its SVG transform and criterion fit. */
export function getContrastRowPose(
  frame: number,
  stagger: number,
  motion: VideoMotion,
): { entrance: number; rise: number } {
  const entrance = Motion.ramp({
    frame,
    at: 36 + stagger,
    dur: motion.hero,
    easing: motion.entrance.easing,
  });
  return { entrance, rise: Motion.mix({ t: entrance, from: 10, to: 0 }) };
}
