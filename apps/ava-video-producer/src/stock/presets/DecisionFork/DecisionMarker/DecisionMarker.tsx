import { Motion } from "../../../../motion";
import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  MARKER_DROP_FROM,
  MARKER_DROP_TO,
  TRAVEL_FROM,
  TRUNK_TOP_Y,
} from "../DecisionFork.constants";
import {
  JUNCTION,
  getDwellDistanceFromRoute,
  getMarkerDistanceFromFrame,
  getPointAtDistanceFromRoute,
  getRouteLengthFromPoints,
  type DecisionRoutePoint,
} from "../decisionRouteHelpers/decisionRouteHelpers";
import { DecisionMarkerMarkerBranch } from "./DecisionMarkerMarkerBranch";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  routePoints: readonly DecisionRoutePoint[];
  accent: string;
  branchId: string;
};

/** The single scenario marker pauses at the junction then takes one rail. */
export function DecisionMarker({
  frame,
  routePoints,
  accent,
  branchId,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const distance = getMarkerDistanceFromFrame({
    frame,
    totalLength: getRouteLengthFromPoints(routePoints),
    dwellDistance: getDwellDistanceFromRoute(routePoints),
    easing: motion.travel.easing,
  });
  const point = getPointAtDistanceFromRoute({ points: routePoints, distance });
  const dropProgress = getForwardProgress({
    frame,
    from: MARKER_DROP_FROM,
    to: MARKER_DROP_TO,
    easing: motion.travel.easing,
  });
  const markerY =
    frame < TRAVEL_FROM
      ? Motion.mix({ t: dropProgress, from: TRUNK_TOP_Y, to: JUNCTION.y })
      : point.y;
  return (
    <DecisionMarkerMarkerBranch
      frame={frame}
      accent={accent}
      branchId={branchId}
      motion={motion}
      point={point}
      markerY={markerY}
    />
  );
}
