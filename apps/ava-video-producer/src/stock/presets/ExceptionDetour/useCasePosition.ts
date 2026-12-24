import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getShareBeforeEnd,
  getTravelledPath,
  JUNCTION,
  type DetourPath,
} from "./detourPath";
import {
  APPROACH_CUE,
  CONTACT_CUE,
  DEPARTURE_CUE,
  SEATED_BY,
} from "./detourSchedule";
import { CASE_START_X, DOCKING_REACH } from "./detourStage.constants";
import { getCueProgress } from "./getCueProgress";

/** Frames the case takes to reach the junction at a tempo of 1. */
const APPROACH_FRAMES = 20;

/**
 * Where the case is, and the part of the branch behind it, undefined before
 * it departs. It stops just short of the card and docks on the contact frame,
 * at every tempo, so nothing touches the card before.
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
  if (frame >= DEPARTURE_CUE) {
    const share =
      getShareBeforeEnd(path, DOCKING_REACH) *
      getCueProgress({ frame, cue: DEPARTURE_CUE, to: CONTACT_CUE, easing });
    const travelled = getTravelledPath(path, frame < CONTACT_CUE ? share : 1);
    return { position: travelled[3], travelled };
  }
  const approach = getCueProgress({
    frame,
    cue: APPROACH_CUE,
    to: Math.min(SEATED_BY, APPROACH_CUE - 1 + scale(APPROACH_FRAMES)),
    easing,
  });
  const x = Motion.mix({ t: approach, from: CASE_START_X, to: JUNCTION.x });
  return { position: { x, y: JUNCTION.y }, travelled: undefined };
}
