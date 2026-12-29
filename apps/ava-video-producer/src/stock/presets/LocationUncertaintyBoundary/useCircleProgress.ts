import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCATION_CUES } from "./locationCues";

/** How long before its cue the growth sets out, so that the cue shows it. */
const LEAD = 0.25;

/** How much of its radius every circle has, from 0 to 1. */
export function useCircleProgress(frame: number): number {
  return getSteadyProgress({
    frame,
    from: LOCATION_CUES.circlesGrow - LEAD,
    to: LOCATION_CUES.circlesWhole,
    easing: GraphicThemeHooks.useGraphicMotion().drawOn.easing,
  });
}
