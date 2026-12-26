import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Drawing } from "./getTransfer";

/** How much of a line is drawn, from 0 to 1, in the pace of the theme. */
export function useDrawnShare({
  frame,
  drawing: { cue, last, frames },
}: Readonly<{ frame: number; drawing: Drawing }>): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return getCueProgress({
    ...{ frame, cue, last, frames: motion.scale(frames) },
    easing: motion.travel.easing,
  });
}
