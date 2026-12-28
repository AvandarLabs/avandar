import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** Everything known at the start fades in here and stands by the last cue. */
const INTRO = { cue: 12, ready: 27, frames: 10, step: 1 };

/** How far one of several things that come in one by one has faded in. */
export function getIntroOpacity({
  frame,
  index = 0,
  numItems = 1,
  motion,
}: Readonly<{
  frame: number;
  index?: number;
  numItems?: number;
  motion: VideoMotion;
}>): number {
  const frames = Math.min(motion.scale(INTRO.frames), INTRO.frames);
  const step = Math.min(
    // A theme with neither tempo nor stagger gives no number at all here.
    motion.scaleStagger(INTRO.step) || 0,
    (INTRO.ready - INTRO.cue - frames) / Math.max(1, numItems - 1),
  );
  const from = INTRO.cue + index * step;
  return getSteadyProgress({
    frame,
    from,
    to: from + frames,
    easing: motion.reveal.easing,
  });
}
