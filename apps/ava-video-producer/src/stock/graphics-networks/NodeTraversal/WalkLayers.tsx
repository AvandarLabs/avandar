import { propLte } from "@avandar/utils";
import { getEdgeKey } from "./getEdgeKey";
import { TraversalEdges } from "./TraversalEdges";
import { TraversalMarker } from "./TraversalMarker";
import { TraversalNodes } from "./TraversalNodes";
import { TraversalRoute } from "./TraversalRoute";
import { TraversalRouteArrowheads } from "./TraversalRouteArrowheads";
import type { Props } from "./NodeTraversal.types";
import type { TraversalWalk } from "./useTraversalWalk";
import type { ReactNode } from "react";

/** The network under its walk: edges, trail, arrowheads, nodes and marker. */
export function WalkLayers({
  props,
  walk,
}: Readonly<{ props: Readonly<Props>; walk: TraversalWalk }>): ReactNode {
  const { input, accent, frame } = props;
  const { motion, color, state, layout } = walk;
  const shared = { frame, accent, motion };
  const dockedHops = walk.schedule.filter(propLte("dockFrame", frame));
  return (
    <>
      <TraversalEdges
        {...shared}
        nodes={input.nodes}
        edges={input.edges}
        layout={layout}
        dockedEdges={new Set(dockedHops.map(getEdgeKey))}
        summary={walk.summary}
      />
      <TraversalRoute {...shared} layout={layout} schedule={walk.schedule} />
      <TraversalRouteArrowheads
        accent={accent}
        layout={layout}
        dockedHops={dockedHops}
      />
      <TraversalNodes
        {...shared}
        nodes={input.nodes}
        labels={layout.labels}
        color={color}
        visitedIndices={state.visitedIndices}
      />
      <TraversalMarker
        state={state}
        node={walk.node}
        accent={accent}
        strokeWidth={walk.scales.stroke(walk.node.strokeWidth)}
        opacity={walk.markerOpacity}
      />
    </>
  );
}
