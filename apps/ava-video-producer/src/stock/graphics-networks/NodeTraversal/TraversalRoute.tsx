import { Route } from "../../graphics-common/Route";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getSegmentPartFromSpan } from "./getTrimmedSegmentFromPoints";
import { ROUTE_LINE_CUE } from "./NodeTraversal.constants";
import { getSpanProgress } from "./traversalBoxHelpers";
import { getEdgeKey } from "./useTraversalLayout";
import type { TraversalRouteData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalRouteData;

/**
 * The traveled trail, growing during each hop's travel from the painted
 * perimeter it leaves to the one it docks at, so its tip first touches
 * the target perimeter on the dock frame itself. A hop that has not
 * started is not mounted at all: at zero progress the line would be a
 * round-capped point, an accent dot marking a route not yet traveled. The
 * same holds for each part of a trail that breaks at a label.
 */
export function TraversalRoute(options: Readonly<Props>): ReactNode {
  return (
    <>
      {options.schedule.map((hop) => {
        const edge = options.layout.edges.get(getEdgeKey(hop));
        const progress = getForwardProgress({
          frame: options.frame,
          from: hop.readyFrame,
          to: hop.dockFrame,
          easing: options.motion.travel.easing,
        });
        if (!edge || progress <= 0) {
          return null;
        }
        return (
          <g key={hop.hopIndex} data-route-step={hop.hopIndex}>
            {edge.spans
              .filter((span) => {
                return progress > span.start;
              })
              .map((span) => {
                return (
                  <Route
                    key={span.start}
                    {...getSegmentPartFromSpan({
                      segment: edge.segment,
                      span,
                    })}
                    progress={getSpanProgress({ span, drawn: progress })}
                    frame={options.frame}
                    at={ROUTE_LINE_CUE}
                    color={options.accent}
                  />
                );
              })}
          </g>
        );
      })}
    </>
  );
}
