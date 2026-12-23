import { Motion } from "../../../motion";
import { getForwardProgress } from "./getForwardProgress";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";
import type { TraversalHop } from "./getTraversalScheduleFromRoute";

/** Where the walk stands on one frame: its prefix and its one marker. */
export type TraversalState = {
  /** Route occurrences docked so far, counting the start. */
  prefixCount: number;
  /** Node indices with at least one docked occurrence. */
  visitedIndices: ReadonlySet<number>;
  marker: Readonly<{ x: number; y: number }>;
};

type StateOptions = Readonly<{
  nodes: NodeTraversalInput["nodes"];
  route: NodeTraversalInput["route"];
  schedule: readonly TraversalHop[];
  frame: number;
  easing: (progress: number) => number;
}>;

function _getTravelingMarker({
  nodes,
  hop,
  frame,
  easing,
}: Readonly<{
  nodes: StateOptions["nodes"];
  hop: TraversalHop;
  frame: number;
  easing: StateOptions["easing"];
}>): TraversalState["marker"] {
  const progress = getForwardProgress({
    frame,
    from: hop.travelStartFrame,
    to: hop.dockFrame,
    easing,
  });
  const from = nodes[hop.fromIndex];
  const to = nodes[hop.toIndex];
  return {
    x: Motion.mix({ t: progress, from: from.x, to: to.x }),
    y: Motion.mix({ t: progress, from: from.y, to: to.y }),
  };
}

/**
 * The traveled prefix and marker position the schedule gives one frame.
 *
 * `NodeTraversal` reads it once and hands the same state to its edges,
 * trail and nodes, so a node accents, the summary grows and the marker
 * docks on the same frame. State counts route occurrences, so a node
 * visited twice appends twice.
 */
export function getTraversalStateFromSchedule({
  nodes,
  route,
  schedule,
  frame,
  easing,
}: StateOptions): TraversalState {
  const completed = schedule.filter((hop) => {
    return frame >= hop.dockFrame;
  }).length;
  const prefixCount = completed + 1;
  const traveling = schedule[completed];
  const marker =
    traveling && frame > traveling.travelStartFrame
      ? _getTravelingMarker({ nodes, hop: traveling, frame, easing })
      : nodes[route[completed]];
  return {
    prefixCount,
    visitedIndices: new Set(route.slice(0, prefixCount)),
    marker: { x: marker.x, y: marker.y },
  };
}
