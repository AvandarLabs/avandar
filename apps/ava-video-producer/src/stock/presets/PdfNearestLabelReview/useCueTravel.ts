import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Travel } from "./reviewCues.constants";

/** How far something that grows from its cue on has come, from 0 to 1. */
export function useCueTravel({
  frame,
  cue,
  last,
}: Readonly<Travel & { frame: number }>): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return getCueProgress({
    ...{ frame, cue, last },
    frames: motion.scale(last - cue),
    easing: motion.travel.easing,
  });
}
