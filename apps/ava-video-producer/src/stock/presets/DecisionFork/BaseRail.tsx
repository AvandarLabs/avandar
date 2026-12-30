import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  GATE_FROM,
  GATE_TO,
  RAIL_DRAW_FROM,
  SETUP_TO,
  getCueFadeProgress,
} from "./DecisionFork.constants";
import {
  getGateDistanceFromRoute,
  getRouteLengthFromPoints,
  getSubpathFromRoute,
  type DecisionRoutePoint,
} from "./decisionRouteHelpers/decisionRouteHelpers";
import type { ReactNode } from "react";

type Props = {
  branchId: string;
  routePoints: readonly DecisionRoutePoint[];
  frame: number;
  isSelected: boolean;
};

type GetBaseRailPathOptions = {
  points: readonly DecisionRoutePoint[];
  frame: number;
  drawn: number;
  isSelected: boolean;
  closed: number;
};

function _getBaseRailPath({
  points,
  drawn,
  isSelected,
  closed,
}: Readonly<GetBaseRailPathOptions>): string {
  const total = getRouteLengthFromPoints(points);
  if (isSelected) {
    return getSubpathFromRoute({ points, distance: total * drawn });
  }
  const truncated = Motion.mix({
    t: closed,
    from: total,
    to: getGateDistanceFromRoute(points),
  });
  return getSubpathFromRoute({
    points,
    distance: Math.min(total * drawn, truncated),
  });
}

function useBaseRailPath({
  routePoints,
  frame,
  isSelected,
}: Pick<Props, "routePoints" | "frame" | "isSelected">): string {
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const motion = GraphicThemeHooks.useGraphicMotion();
  const drawn = getCueFadeProgress({
    frame,
    from: RAIL_DRAW_FROM,
    duration: motion.scale(edge.drawDuration),
    finishBy: SETUP_TO,
    easing: motion.curve(edge.drawEasing),
  });
  const closed = getCueFadeProgress({
    frame,
    from: GATE_FROM,
    duration: motion.sheet,
    finishBy: GATE_TO,
    easing: motion.reveal.easing,
  });
  return _getBaseRailPath({
    points: routePoints,
    frame,
    drawn,
    isSelected,
    closed,
  });
}

/**
 * One branch's faint rail, drawn in over the setup and cut at its gate
 * when the branch goes untaken, so no stub reaches its outcome.
 */
export function BaseRail({
  branchId,
  routePoints,
  frame,
  isSelected,
}: Readonly<Props>): ReactNode {
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const d = useBaseRailPath({ routePoints, frame, isSelected });
  return (
    <g data-branch-route={branchId}>
      <SketchedShape
        shape={{
          kind: "path",
          d,
        }}
        profile={edge.sketch}
        fill="none"
        stroke={color.line}
        strokeWidth={scales.stroke(edge.strokeWidth)}
        strokeLinecap={edge.cap}
      />
    </g>
  );
}
