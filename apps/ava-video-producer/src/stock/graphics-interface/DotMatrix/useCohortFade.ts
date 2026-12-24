import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The most frames a part takes to appear, so each beat starts settled. */
const LONGEST_FADE = 14;
/** What shows on the cue itself, so that its frame is never empty. */
const FIRST_OPACITY = 0.4;

/**
 * Opacity of a part of `DotMatrix` that appears in place. It is bare before its
 * cue, plainly seen on it and settled within 14 frames, whatever the theme's
 * length and curve.
 */
export function useCohortFade({
  frame,
  cue,
}: Readonly<{ frame: number; cue: number }>): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (frame < cue || motion.entranceStyle === "none") {
    return Number(frame >= cue);
  }
  const progress = getSteadyProgress({
    frame,
    from: cue,
    to: cue + Math.min(LONGEST_FADE, motion.entrance.duration),
    easing: motion.entrance.easing,
  });
  return FIRST_OPACITY + (1 - FIRST_OPACITY) * progress;
}
