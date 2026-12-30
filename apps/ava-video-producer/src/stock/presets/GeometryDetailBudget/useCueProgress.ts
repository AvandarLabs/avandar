import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * How far something has come since its cue, from 0 to 1, in the theme's time
 * for that step. It is complete by its last frame under every theme.
 */
export function useCueProgress({
  step,
  ...span
}: Readonly<{
  frame: number;
  cue: number;
  /** The frame it is complete on at the latest. */
  last: number;
  step: "reveal" | "drawOn";
}>): number {
  const { duration, easing } = GraphicThemeHooks.useGraphicMotion()[step];
  return getCueProgress({ ...span, frames: duration, easing });
}
