import { useContext } from "react";
import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDelayFromStagger } from "./getDelayFromStagger";
import { getKeyedEdgesFromNodes } from "./getKeyedEdgesFromNodes";
import { getTraversalScheduleFromRoute } from "./getTraversalScheduleFromRoute";
import { getTraversalStateFromSchedule } from "./getTraversalStateFromSchedule";
import { EDGE_CUE, TRAVERSAL_ARRIVAL_CUE } from "./NodeTraversal.constants";
import { TraversalPresentationContext } from "./TraversalPresentationContext";
import { useTraversalLayout } from "./useTraversalLayout";
import type { Props } from "./NodeTraversal.types";

type Summary = {
  label: string;
  reserveLabel: string;
  opacity: number;
};

function _getSummary({
  input,
  mode,
  prefixCount,
  isComplete,
}: Readonly<{
  input: Props["input"];
  mode: "prefix" | "deferred" | "hidden";
  prefixCount: number;
  isComplete: boolean;
}>): Summary | undefined {
  if (mode === "hidden") {
    return undefined;
  }
  const labels = input.route.map((index) => {
    return input.nodes[index].label;
  });
  const reserveLabel = labels.join(" → ");
  return mode === "deferred"
    ? { label: reserveLabel, reserveLabel, opacity: isComplete ? 1 : 0 }
    : {
        label: labels.slice(0, prefixCount).join(" → "),
        reserveLabel,
        opacity: 1,
      };
}

type GraphicMotion = ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;

type EdgeStyle = ReturnType<
  typeof GraphicThemeHooks.useGraphicProps<"Edge", object>
>;

/**
 * Per hop, the frame both its nodes have arrived and its edge has drawn.
 * Arrivals and draws stretch with tempo and stagger while the authored
 * travel window does not, so the schedule waits for the latest end and
 * still lands on its dock frame.
 */
function _getHopReadyFrames({
  input,
  motion,
  edge,
}: Readonly<{
  input: Props["input"];
  motion: GraphicMotion;
  edge: EdgeStyle;
}>): number[] {
  const keyed = getKeyedEdgesFromNodes({
    edges: input.edges,
    nodes: input.nodes,
  });
  const arrivalEnd = (nodeIndex: number) => {
    return (
      TRAVERSAL_ARRIVAL_CUE +
      getDelayFromStagger({ index: nodeIndex, stagger: motion.stagger.list }) +
      motion.entrance.duration
    );
  };
  return input.route.slice(0, -1).map((fromIndex, hopIndex) => {
    const toIndex = input.route[hopIndex + 1];
    const step = keyed.find((candidate) => {
      return candidate.fromIndex === fromIndex && candidate.toIndex === toIndex;
    });
    const edgeEnd = step
      ? EDGE_CUE +
        getDelayFromStagger({
          index: step.stepOffset,
          stagger: motion.stagger.edge,
        }) +
        motion.scale(edge.drawDuration)
      : 0;
    return Math.max(arrivalEnd(fromIndex), arrivalEnd(toIndex), edgeEnd);
  });
}

/** Everything one frame of a walk is drawn from. */
export type TraversalWalk = {
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
  motion: GraphicMotion;
  node: ReturnType<typeof GraphicThemeHooks.useGraphicProps<"Node", object>>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  layout: ReturnType<typeof useTraversalLayout>;
  schedule: ReturnType<typeof getTraversalScheduleFromRoute>;
  state: ReturnType<typeof getTraversalStateFromSchedule>;
  /** How far the marker has come in, from 0 to 1. */
  markerOpacity: number;
  /** The route in words, or undefined when it is hidden. */
  summary: Summary | undefined;
};

type GetScheduleAndStateOptions = {
  input: Props["input"];
  motion: GraphicMotion;
  edge: EdgeStyle;
  trim: number;
  frame: number;
};

function _getScheduleAndState({
  input,
  motion,
  edge,
  trim,
  frame,
}: Readonly<GetScheduleAndStateOptions>) {
  const schedule = getTraversalScheduleFromRoute({
    nodes: input.nodes,
    route: input.route,
    trim,
    hopReadyFrames: _getHopReadyFrames({ input, motion, edge }),
  });
  const state = getTraversalStateFromSchedule({
    nodes: input.nodes,
    route: input.route,
    edges: input.edges,
    schedule,
    frame,
    easing: motion.travel.easing,
  });
  return { schedule, state };
}

function _getMarkerOpacity({
  frame,
  nodeIndex,
  motion,
}: Readonly<{
  frame: number;
  nodeIndex: number;
  motion: GraphicMotion;
}>): number {
  return Motion.ramp({
    frame,
    at:
      TRAVERSAL_ARRIVAL_CUE +
      getDelayFromStagger({ index: nodeIndex, stagger: motion.stagger.list }),
    dur: motion.entrance.duration,
    easing: motion.entrance.easing,
  });
}

/** A walk at one frame: its layout, its hops and what its summary says. */
export function useTraversalWalk({
  input,
  frame,
}: Readonly<Props>): TraversalWalk {
  const { routeSummary = "prefix" } = useContext(TraversalPresentationContext);
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const node = GraphicThemeHooks.useGraphicProps({ name: "Node", props: {} });
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const trim =
    node.radiusLg + node.ringSpread + scales.stroke(node.strokeWidth) / 2;
  const { schedule, state } = _getScheduleAndState({
    input,
    motion,
    edge,
    trim,
    frame,
  });
  const markerOpacity = _getMarkerOpacity({
    frame,
    nodeIndex: input.route[state.prefixCount - 1],
    motion,
  });
  const summary = _getSummary({
    input,
    mode: input.showRouteLabel ? routeSummary : "hidden",
    prefixCount: state.prefixCount,
    isComplete: state.prefixCount >= input.route.length,
  });
  const layout = useTraversalLayout({
    input,
    trim,
    reserveLabel: summary?.reserveLabel,
  });
  const walk = { color, motion, node, scales, layout, schedule, state };
  return { ...walk, markerOpacity, summary };
}
