import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress";
import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPointOnPath } from "../coordinationPlan/getPointOnPath";
import { CUE } from "./coordinationCues.constants";
import { getHandlerPose } from "./getHandlerPose";
import { getRepresentativePose } from "./getRepresentativePose";
import type { CoordinationPlan } from "../coordinationPlan/coordinationPlan.types";
import type { CoordinationPose, PlanState } from "./coordinationPose.types";

type Options = Readonly<{ plan: CoordinationPlan; frame: number }>;

/** Finds what the plan says on a frame. */
function _getState(frame: number): PlanState {
  if (frame >= CUE.contact) {
    return "agreed";
  }
  return frame >= CUE.lift ? "transit" : "initial";
}

/**
 * Finds where the marker, both people and the light are on one frame. One
 * schedule drives them all, so that a hand never leaves what it carries.
 */
export function useCoordinationPose({
  plan,
  frame,
}: Options): CoordinationPose {
  const { travel, reveal, depart } = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(travel.easing);
  const getProgress = (from: number, to: number): number => {
    return getSteadyProgress({ frame, from, to, easing });
  };
  const marker = getPointOnPath({
    path: plan.carryPath,
    progress: getProgress(CUE.lift, CUE.contact),
  });
  const lit = getCueProgress({
    frame,
    cue: CUE.tap,
    frames: reveal.duration,
    last: CUE.lit,
    easing: reveal.easing,
  });
  const faded = getSteadyProgress({
    frame,
    from: CUE.dim,
    to: Math.min(CUE.dim + depart.duration, CUE.dark),
    easing: depart.easing,
  });
  return {
    state: _getState(frame),
    marker,
    handler: getHandlerPose({ plan, marker, getProgress }),
    representative: getRepresentativePose({
      targetIndex: plan.targetIndex,
      getProgress,
    }),
    light: lit * (1 - faded),
  };
}
