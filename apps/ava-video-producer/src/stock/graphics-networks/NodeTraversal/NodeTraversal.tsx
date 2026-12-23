import { Motion } from "../../../motion";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getKeyedEdgesFromNodes } from "./getKeyedEdgesFromNodes";
import { getTraversalScheduleFromRoute } from "./getTraversalScheduleFromRoute";
import { getTraversalStateFromSchedule } from "./getTraversalStateFromSchedule";
import { EDGE_CUE, TRAVERSAL_ARRIVAL_CUE } from "./NodeTraversal.constants";
import { TraversalEdges } from "./TraversalEdges";
import { TraversalMarker } from "./TraversalMarker";
import { TraversalNodes } from "./TraversalNodes";
import { TraversalRoute } from "./TraversalRoute";
import { TraversalRouteArrowheads } from "./TraversalRouteArrowheads";
import { getEdgeKey, useTraversalLayout } from "./useTraversalLayout";
import type { TraversalState } from "./getTraversalStateFromSchedule";
import type { Props } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Summary = Readonly<{
  label: string;
  reserveLabel: string;
  opacity: number;
}>;

function _getSummary({
  input,
  mode,
  prefixCount,
  isComplete,
}: Readonly<{
  input: Props["input"];
  mode: NonNullable<Props["routeSummaryMode"]>;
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
      nodeIndex * motion.stagger.list +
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
        step.stepOffset * motion.stagger.edge +
        motion.scale(edge.drawDuration)
      : 0;
    return Math.max(arrivalEnd(fromIndex), arrivalEnd(toIndex), edgeEnd);
  });
}

function useTraversalWalk({
  input,
  frame,
  routeSummaryMode,
  holdFrame,
}: Readonly<Props>) {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const node = GraphicThemeHooks.useGraphicProps({ name: "Node", props: {} });
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const effectiveFrame =
    holdFrame === undefined ? frame : Math.min(frame, holdFrame);
  const trim =
    node.radiusLg + node.ringSpread + scales.stroke(node.strokeWidth) / 2;
  const { schedule, state } = _getScheduleAndState({
    input,
    motion,
    edge,
    trim,
    frame: effectiveFrame,
  });
  const markerOpacity = _getMarkerOpacity({
    frame: effectiveFrame,
    nodeIndex: input.route[state.prefixCount - 1],
    motion,
  });
  const summary = _getSummary({
    input,
    mode: routeSummaryMode ?? (input.showRouteLabel ? "prefix" : "hidden"),
    prefixCount: state.prefixCount,
    isComplete: state.prefixCount >= input.route.length,
  });
  const layout = useTraversalLayout({
    input,
    trim,
    reserveLabel: summary?.reserveLabel,
  });
  const walk = { color, motion, node, scales, layout, schedule, state };
  return { ...walk, markerOpacity, summary, effectiveFrame };
}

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
    at: TRAVERSAL_ARRIVAL_CUE + nodeIndex * motion.stagger.list,
    dur: motion.entrance.duration,
    easing: motion.entrance.easing,
  });
}

type Walk = ReturnType<typeof useTraversalWalk>;

function _renderWalkLayers({
  props,
  walk,
}: Readonly<{ props: Readonly<Props>; walk: Walk }>): ReactNode {
  const { input, accent } = props;
  const { effectiveFrame: frame, motion, color, state, layout } = walk;
  const shared = { frame, accent, motion };
  const dockedHops = walk.schedule.filter((hop) => {
    return frame >= hop.dockFrame;
  });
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

/**
 * One authored walk through a directed network, docked hop by hop.
 *
 * Only the start accents before travel. During each hop the trail grows
 * to the next painted perimeter and touches it as the marker docks,
 * which accents one more route occurrence, points the trail with an
 * arrowhead and appends the label to the summary, reserved from the full
 * route from the first frame.
 */
export function NodeTraversal(props: Readonly<Props>): ReactNode {
  const walk = useTraversalWalk(props);
  return (
    <g>
      <Eyebrow
        fit={{
          slotId: "displayCopy.directedTraversal",
          fieldPath: ["displayCopy", "directedTraversal"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["node-traversal"].directedTraversal,
        })}
      </Eyebrow>
      {_renderWalkLayers({ props, walk })}
    </g>
  );
}
