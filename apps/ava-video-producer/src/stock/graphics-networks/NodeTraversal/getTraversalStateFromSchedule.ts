import { Motion } from "../../../motion";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getEdgeOffsetFromEdges } from "./trimmedSegmentHelpers";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";
import type { TraversalHop } from "./getTraversalScheduleFromRoute";
import { propLte } from "@avandar/utils";

/** Where the walk stands on one frame: its prefix and its one marker. */
export type TraversalState = {
  /** Route occurrences docked so far, counting the start. */
  prefixCount: number;
  /** Node indices with at least one docked occurrence. */
  visitedIndices: ReadonlySet<number>;
  marker: Readonly<{ x: number; y: number }>;
};

type StateOptions = {
  nodes: NodeTraversalInput["nodes"];
  route: NodeTraversalInput["route"];
  edges: NodeTraversalInput["edges"];
  schedule: readonly TraversalHop[];
  frame: number;
  easing: (progress: number) => number;
};

type GetTravelingMarkerOptions = {
  nodes: StateOptions["nodes"];
  edges: StateOptions["edges"];
  hop: TraversalHop;
  frame: number;
  easing: StateOptions["easing"];
};

function _getTravelingMarker({
  nodes,
  edges,
  hop,
  frame,
  easing,
}: Readonly<GetTravelingMarkerOptions>): TraversalState["marker"] {
  const progress = getForwardProgress({
    frame,
    from: hop.readyFrame,
    to: hop.dockFrame,
    easing,
  });
  const from = nodes[hop.fromIndex];
  const to = nodes[hop.toIndex];
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const offset = getEdgeOffsetFromEdges({
    edges,
    fromIndex: hop.fromIndex,
    toIndex: hop.toIndex,
  });
  // On a reciprocal pair the trail runs beside the center line; the
  // marker rides that same line between its docks and eases back onto
  // each center to land exactly on the node it docks at.
  const sway =
    offset === 0 || distance === 0 ? 0 : Math.sin(Math.PI * progress);
  const shift = {
    x: distance === 0 ? 0 : (-(to.y - from.y) / distance) * offset * sway,
    y: distance === 0 ? 0 : ((to.x - from.x) / distance) * offset * sway,
  };
  return {
    x: Motion.mix({ t: progress, from: from.x, to: to.x }) + shift.x,
    y: Motion.mix({ t: progress, from: from.y, to: to.y }) + shift.y,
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
  edges,
  schedule,
  frame,
  easing,
}: Readonly<StateOptions>): TraversalState {
  const completed = schedule.filter(propLte("dockFrame", frame)).length;
  const prefixCount = completed + 1;
  const traveling = schedule[completed];
  const marker =
    traveling && frame > traveling.readyFrame
      ? _getTravelingMarker({ nodes, edges, hop: traveling, frame, easing })
      : nodes[route[completed]];
  return {
    prefixCount,
    visitedIndices: new Set(route.slice(0, prefixCount)),
    marker: { x: marker.x, y: marker.y },
  };
}
