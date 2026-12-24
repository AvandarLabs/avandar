import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The most frames a part takes to appear, so each beat starts settled. */
const LONGEST_FADE = 14;

/**
 * Opacity of a part of `DotMatrix` that appears in place. It is bare before its
 * cue and settled within 14 frames, however slow the theme is.
 */
export function useCohortFade({
  frame,
  cue,
}: Readonly<{ frame: number; cue: number }>): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (frame < cue || motion.entranceStyle === "none") {
    return Number(frame >= cue);
  }
  // Progress is 0 on its first frame, so it sets out a frame before the cue.
  return getSteadyProgress({
    frame,
    from: cue - 1,
    to: cue - 1 + Math.min(LONGEST_FADE, motion.entrance.duration),
    easing: motion.entrance.easing,
  });
}
