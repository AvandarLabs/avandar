import { Motion } from "../../../motion";
import {
  SEPARATE_CUE,
  SEPARATE_FRAMES,
} from "./PipelineStepSpliceTextGeometry";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

export { SEPARATE_CUE, SEPARATE_FRAMES };
/** How far the original steps have separated, 0 to 1. */
export function getSeparationFromFrame({
  frame,
  motion,
}: Readonly<{
  frame: number;
  motion: VideoMotion;
}>): number {
  return Motion.ramp({
    frame,
    at: SEPARATE_CUE,
    dur: motion.scale(SEPARATE_FRAMES),
    easing: motion.travel.easing,
  });
}
