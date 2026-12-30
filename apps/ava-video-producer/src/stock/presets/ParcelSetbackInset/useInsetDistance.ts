import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SETBACK_CUES } from "./setbackCues.constants";
import { MAP } from "./setbackPlaces.constants";

/** How far the inner lines have come by now, on the canvas. */
export function useInsetDistance({
  frame,
  setback,
}: Readonly<{ frame: number; setback: number }>): number {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const progress = getSteadyProgress({
    frame,
    from: SETBACK_CUES.insetStarts,
    to: SETBACK_CUES.insetEnds,
    easing,
  });
  return progress * setback * MAP.unit;
}
