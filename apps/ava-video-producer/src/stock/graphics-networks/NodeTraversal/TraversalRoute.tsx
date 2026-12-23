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

/**
 * The traveled trail, growing during each hop's travel from the painted
 * perimeter it leaves to the one it docks at, so its tip first touches
 * the target perimeter on the dock frame itself. A hop that has not
 * started is not mounted at all: at zero progress the line would be a
 * round-capped point, an accent dot marking a route not yet traveled.
 */
export function TraversalRoute(options: Readonly<Props>): ReactNode {
  return (
    <>
      {options.schedule.map((hop) => {
        const progress = getForwardProgress({
          frame: options.frame,
          from: hop.readyFrame,
          to: hop.dockFrame,
          easing: options.motion.travel.easing,
        });
        if (progress <= 0) {
          return null;
        }
        const segment = getTrimmedSegmentFromPoints({
          from: options.nodes[hop.fromIndex],
          to: options.nodes[hop.toIndex],
          trim: options.trim,
          offset: getEdgeOffsetFromEdges({
            edges: options.edges,
            fromIndex: hop.fromIndex,
            toIndex: hop.toIndex,
          }),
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
