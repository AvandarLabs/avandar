import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCueOpacity } from "./getCueOpacity";
import { ENTERING_CARD, SEATED_CARD, SET_ASIDE_CARD } from "./selectionLayout";
import {
  CONTACT_CUE,
  OPENED_BY,
  ORIGINAL_CUE,
  ORIGINAL_LEAVES_AFTER,
  REPLACEMENT_ENTERS_AFTER,
  SLOT_CLEARED_BY,
} from "./selectionSchedule";

/** Frames the original takes to leave the slot at a tempo of 1. */
const LEAVING_FRAMES = 16;

type CardPose = { x: number; width: number; opacity: number };

function _getPose({
  progress,
  from,
  to,
}: Readonly<{
  progress: number;
  from: Readonly<{ x: number; width: number }>;
  to: Readonly<{ x: number; width: number }>;
}>): Omit<CardPose, "opacity"> {
  return {
    x: Motion.mix({ t: progress, from: from.x, to: to.x }),
    width: Motion.mix({ t: progress, from: from.width, to: to.width }),
  };
}

/**
 * Where both cards are in a frame. The original leaves the slot whole before
 * the replacement appears. The replacement sets out on its cue and lands on
 * contact at every tempo, on the theme's curve.
 */
export function useSelectionMoves(frame: number): {
  original: CardPose;
  replacement: CardPose;
} {
  const { scale, travel, reveal } = GraphicThemeHooks.useGraphicMotion();
  const { easing } = travel;
  const leaving = getSteadyProgress({
    frame,
    from: ORIGINAL_LEAVES_AFTER,
    to: Math.min(
      SLOT_CLEARED_BY,
      ORIGINAL_LEAVES_AFTER + scale(LEAVING_FRAMES),
    ),
    easing,
  });
  const entering = getSteadyProgress({
    frame,
    from: REPLACEMENT_ENTERS_AFTER,
    to: CONTACT_CUE,
    easing,
  });
  return {
    original: {
      ..._getPose({ progress: leaving, from: SEATED_CARD, to: SET_ASIDE_CARD }),
      opacity: getCueOpacity({
        frame,
        cue: ORIGINAL_CUE,
        fullBy: OPENED_BY,
        step: reveal,
      }),
    },
    replacement: {
      ..._getPose({ progress: entering, from: ENTERING_CARD, to: SEATED_CARD }),
      opacity: getCueOpacity({
        frame,
        cue: REPLACEMENT_ENTERS_AFTER + 1,
        fullBy: CONTACT_CUE,
        step: reveal,
      }),
    },
  };
}
