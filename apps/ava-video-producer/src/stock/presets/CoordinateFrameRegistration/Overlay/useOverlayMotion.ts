import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REGISTRATION_CUES } from "../registrationCues.constants";

/** What the second grid does over the first one on a frame, from 0 to 1. */
type OverlayMotion = {
  /** Its way from the first grid's numbers to its own. */
  progress: number;
  /** How far its lines have stepped back behind the points. */
  quiet: number;
};

/** Reads how far the second grid has come over the first one. */
export function useOverlayMotion(frame: number): OverlayMotion {
  const { travel, exit } = GraphicThemeHooks.useGraphicMotion();
  const { overlayLeaves, overlayRests, overlayQuiet } = REGISTRATION_CUES;
  return {
    progress: getSteadyProgress({
      frame,
      from: overlayLeaves,
      to: overlayRests,
      easing: travel.easing,
    }),
    quiet: getSteadyProgress({
      frame,
      from: overlayRests,
      to: overlayQuiet,
      easing: exit.easing,
    }),
  };
}
