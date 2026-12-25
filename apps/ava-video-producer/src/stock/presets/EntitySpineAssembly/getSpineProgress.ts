import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/**
 * The usual length of a move, as a share of the frames it has. A slower theme
 * takes longer and is still done in time for the step after it.
 */
const USUAL_SHARE = 0.8;

/**
 * How far a move between two frames has come, from 0 to 1. It is as quick as
 * the theme's tempo and always done in time for the step after it.
 */
export function getSpineProgress({
  frame,
  motion,
  move: { cue, last },
}: Readonly<{
  frame: number;
  motion: VideoMotion;
  move: Readonly<{ cue: number; last: number }>;
}>): number {
  return getCueProgress({
    frame,
    cue,
    last,
    frames: motion.scale(USUAL_SHARE * (last - cue)),
    easing: motion.travel.easing,
  });
}
