import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TAP_EMPHASIS } from "./getIngressFromFrame";

/** The most frames the emphasis takes to come, and to go. */
const LONGEST_CHANGE = 7;

/**
 * How strongly the outward marks stand out on a frame, from 0 to 1. All of them
 * answer together and in place, long after the first event has ended, to say
 * that subscribers connect here and nothing about who receives what.
 */
export function useTapEmphasis(frame: number): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { from, to } = TAP_EMPHASIS;
  // Progress is 0 on its first frame, so it sets out a frame before the cue.
  const risen = getSteadyProgress({
    frame,
    from: from - 1,
    to: from - 1 + Math.min(LONGEST_CHANGE, motion.panel),
    easing: motion.entrance.easing,
  });
  const cleared = getSteadyProgress({
    frame,
    from: to - Math.min(LONGEST_CHANGE, motion.panel),
    to,
    easing: motion.exit.easing,
  });
  return frame < from ? 0 : risen * (1 - cleared);
}
