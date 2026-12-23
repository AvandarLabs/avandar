import { Route } from "../../graphics-common/Route";
import { getForwardProgress } from "./getForwardProgress";
import {
  getEdgeOffsetFromEdges,
  getTrimmedSegmentFromPoints,
} from "./getTrimmedSegmentFromPoints";
import { ROUTE_LINE_CUE } from "./NodeTraversal.constants";
import type { TraversalRouteData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalRouteData;

/** The traveled trail, extended by one hop at each dock. */
export function TraversalRoute(options: Readonly<Props>): ReactNode {
  return (
    <>
      {options.schedule.map((hop) => {
        // The trail runs center to center under the nodes, which paint
        // over its ends so it meets each perimeter. Only its sideways
        // offset follows the trimmed neutral edge it travels.
        const segment = getTrimmedSegmentFromPoints({
          from: options.nodes[hop.fromIndex],
          to: options.nodes[hop.toIndex],
          trim: 0,
          offset: getEdgeOffsetFromEdges({
            edges: options.edges,
            fromIndex: hop.fromIndex,
            toIndex: hop.toIndex,
          }),
        });
        const progress = getForwardProgress({
          frame: options.frame,
          from: hop.travelStartFrame,
          to: hop.dockFrame,
          easing: options.motion.travel.easing,
        });
        return (
          <g key={hop.hopIndex} data-route-step={hop.hopIndex}>
            <Route
              from={segment.from}
              to={segment.to}
              progress={progress}
              frame={options.frame}
              at={ROUTE_LINE_CUE}
              color={options.accent}
            />
          </g>
        );
      })}
    </>
  );
}
