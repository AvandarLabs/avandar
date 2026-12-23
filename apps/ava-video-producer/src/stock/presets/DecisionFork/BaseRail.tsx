import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getGateDistanceFromRoute,
  getRouteLengthFromPoints,
  getSubpathFromRoute,
  type DecisionRoutePoint,
} from "./DecisionRoute/DecisionRoute";
import { getForwardProgress } from "./DecisionRoute/getForwardProgress";
import type { ReactNode } from "react";

type Props = Readonly<{
  branchId: string;
  routePoints: readonly DecisionRoutePoint[];
  frame: number;
  isSelected: boolean;
}>;

const RAIL_FROM = 18;
const RAIL_TO = 31;
const GATE_FROM = 63;
const GATE_TO = 72;

type GetBaseRailPathOptions = {
  points: readonly DecisionRoutePoint[];
  frame: number;
  drawn: number;
  isSelected: boolean;
  revealEasing: (progress: number) => number;
};

function _getBaseRailPath({
  points,
  frame,
  drawn,
  isSelected,
  revealEasing,
}: Readonly<GetBaseRailPathOptions>): string {
  const total = getRouteLengthFromPoints(points);
  if (isSelected) {
    return getSubpathFromRoute({ points, distance: total * drawn });
  }
  const closed = getForwardProgress({
    frame,
    from: GATE_FROM,
    to: GATE_TO,
    easing: revealEasing,
  });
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

/**
 * One branch's faint rail, drawn in over the setup and cut at its gate
 * when the branch goes untaken, so no stub reaches its outcome.
 */
export function BaseRail({
  branchId,
  routePoints,
  frame,
  isSelected,
}: Props): ReactNode {
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const drawn = getForwardProgress({
    frame,
    from: RAIL_FROM,
    to: RAIL_TO,
    easing: motion.curve(edge.drawEasing),
  });
  return (
    <g data-branch-route={branchId}>
      <SketchedShape
        shape={{
          kind: "path",
          d: _getBaseRailPath({
            points: routePoints,
            frame,
            drawn,
            isSelected,
            revealEasing: motion.reveal.easing,
          }),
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
