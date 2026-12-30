import { Motion } from "../../../motion";
import { getProgressFromCue } from "../../primitives/getProgressFromCue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getTravelledPath,
  JUNCTION,
  type DetourPath,
} from "./detourPathHelpers";
import {
  APPROACH_CUE,
  CONTACT_CUE,
  DEPARTURE_CUE,
  SEATED_BY,
} from "./detourSchedule";
import { CASE_START_X } from "./detourStage.constants";
import { getDockingProgress } from "./getDockingProgress";

/** Frames the case takes to reach the junction at a tempo of 1. */
const APPROACH_FRAMES = 20;

/**
 * Where the case is, and the part of the branch behind it, undefined before
 * it departs. It slows down until it touches the card on the contact frame, at
 * every tempo, and never before.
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
    const travelled = getTravelledPath(
      path,
      getDockingProgress({
        frame,
        cue: DEPARTURE_CUE,
        to: CONTACT_CUE,
        easing,
      }),
    );
    return { position: travelled[3], travelled };
  }
  const approach = getProgressFromCue({
    frame,
    cue: APPROACH_CUE,
    to: Math.min(SEATED_BY, APPROACH_CUE - 1 + scale(APPROACH_FRAMES)),
    easing,
  });
  const x = Motion.mix({ t: approach, from: CASE_START_X, to: JUNCTION.x });
  return { position: { x, y: JUNCTION.y }, travelled: undefined };
}
