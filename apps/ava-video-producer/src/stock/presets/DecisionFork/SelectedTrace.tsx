import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getDwellDistanceFromRoute,
  getMarkerDistanceFromFrame,
  getRouteLengthFromPoints,
  getSubpathFromRoute,
  type DecisionRoutePoint,
} from "./decisionRouteHelpers/decisionRouteHelpers";
import type { ReactNode } from "react";

type Props = {
  routePoints: readonly DecisionRoutePoint[];
  frame: number;
  accent: string;
};

/**
 * The accent trace under the traveling marker, sampled from the same arc
 * length so its tip never leaves the marker.
 */
export function SelectedTrace({
  routePoints,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const distance = getMarkerDistanceFromFrame({
    frame,
    totalLength: getRouteLengthFromPoints(routePoints),
    dwellDistance: getDwellDistanceFromRoute(routePoints),
    easing: motion.travel.easing,
  });
  if (distance <= 0) {
    return null;
  }
  return (
    <g data-route-trace="selected">
      <SketchedShape
        shape={{
          kind: "path",
          d: getSubpathFromRoute({ points: routePoints, distance }),
        }}
        profile={edge.sketch}
        fill="none"
        stroke={accent}
        strokeWidth={scales.stroke(style.selectedWidth)}
        strokeLinecap={edge.cap}
      />
    </g>
  );
}
