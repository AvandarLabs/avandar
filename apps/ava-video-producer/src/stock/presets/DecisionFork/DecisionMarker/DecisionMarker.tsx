import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  JUNCTION,
  getDwellDistanceFromRoute,
  getMarkerDistanceFromFrame,
  getPointAtDistanceFromRoute,
  getRouteLengthFromPoints,
  type DecisionRoutePoint,
} from "../DecisionRoute/DecisionRoute";
import { getForwardProgress } from "../DecisionRoute/getForwardProgress";
import { DecisionMarkerMarkerBranch } from "./DecisionMarkerMarkerBranch";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  routePoints: readonly DecisionRoutePoint[];
  accent: string;
  branchId: string;
};

const DROP_FROM = 18;
const DROP_TO = 32;
const DROP_TOP_Y = 174;
const TRAVEL_FROM = 72;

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
    from: DROP_FROM,
    to: DROP_TO,
    easing: motion.travel.easing,
  });
  const markerY =
    frame < TRAVEL_FROM
      ? Motion.mix({ t: dropProgress, from: DROP_TOP_Y, to: JUNCTION.y })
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
