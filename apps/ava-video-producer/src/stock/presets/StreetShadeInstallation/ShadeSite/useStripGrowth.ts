import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHADE_CUES } from "../shadeCues.constants";

/** The most frames that one strip starts after the one before it. */
const LONGEST_STAGGER = 4;
const USUAL_GROWTH = 34;

/** How much of its final width a strip of new shade has on a frame. */
export function useStripGrowth({
  frame,
  index,
}: Readonly<{ frame: number; index: number }>): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  // Without a tempo the theme's stagger is no number.
  const stagger = Math.min(
    motion.scaleStagger(LONGEST_STAGGER) || 0,
    LONGEST_STAGGER,
  );
  const start = SHADE_CUES.growth + index * stagger;
  return getSteadyProgress({
    frame,
    from: start - 0.25,
    to: Math.min(start + motion.scale(USUAL_GROWTH), SHADE_CUES.grown),
    easing: motion.travel.easing,
  });
}
