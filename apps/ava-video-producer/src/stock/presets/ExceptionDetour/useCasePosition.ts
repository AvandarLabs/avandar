import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTravelledPath, JUNCTION, type DetourPath } from "./detourPath";
import {
  APPROACH_AFTER,
  CONTACT_CUE,
  DEPARTURE_AFTER,
  SEATED_BY,
} from "./detourSchedule";
import { CASE_START_X } from "./detourStage.constants";

/** Frames the case takes to reach the junction at a tempo of 1. */
const APPROACH_FRAMES = 20;

/**
 * Where the case is, and the part of the branch behind it, undefined before
 * it departs. It meets the card on its cue at every tempo.
 */
export function useCasePosition({
  frame,
  path,
}: Readonly<{ frame: number; path: DetourPath }>): {
  position: { x: number; y: number };
  travelled: DetourPath | undefined;
} {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const { easing } = travel;
  if (frame > DEPARTURE_AFTER) {
    const share = getSteadyProgress({
      frame,
      from: DEPARTURE_AFTER,
      to: CONTACT_CUE,
      easing,
    });
    const travelled = getTravelledPath(path, share);
    return { position: travelled[3], travelled };
  }
  const approach = getSteadyProgress({
    frame,
    from: APPROACH_AFTER,
    to: Math.min(SEATED_BY, APPROACH_AFTER + scale(APPROACH_FRAMES)),
    easing,
  });
  const x = Motion.mix({ t: approach, from: CASE_START_X, to: JUNCTION.x });
  return { position: { x, y: JUNCTION.y }, travelled: undefined };
}
