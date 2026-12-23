import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTraversalScheduleFromRoute } from "./getTraversalScheduleFromRoute";
import { getTraversalStateFromSchedule } from "./getTraversalStateFromSchedule";
import { TraversalEdges } from "./TraversalEdges";
import { TraversalMarker } from "./TraversalMarker";
import { TraversalNodes } from "./TraversalNodes";
import { TraversalRoute } from "./TraversalRoute";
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

function useTraversalWalk({
  input,
  frame,
  routeSummaryMode,
  holdFrame,
}: Readonly<Props>) {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const node = GraphicThemeHooks.useGraphicProps({ name: "Node", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const effectiveFrame =
    holdFrame === undefined ? frame : Math.min(frame, holdFrame);
  const trim =
    node.radiusLg + node.ringSpread + scales.stroke(node.strokeWidth) / 2;
  const schedule = getTraversalScheduleFromRoute({
    nodes: input.nodes,
    route: input.route,
    edges: input.edges,
    trim,
  });
  const state = getTraversalStateFromSchedule({
    nodes: input.nodes,
    route: input.route,
    schedule,
    frame: effectiveFrame,
    easing: motion.travel.easing,
  });
  const summary = _getSummary({
    input,
    mode: routeSummaryMode ?? (input.showRouteLabel ? "prefix" : "hidden"),
    prefixCount: state.prefixCount,
    isComplete: state.prefixCount >= input.route.length,
  });
  return {
    color,
    motion,
    node,
    trim,
    schedule,
    state,
    summary,
    effectiveFrame,
  };
}

/**
 * One authored walk through a directed network, docked hop by hop.
 *
 * Only the start accents before travel. Each dock accents one more route
 * occurrence, extends the trail to its perimeter and appends its label
 * to the summary, which reserves the full route from the first frame.
 */
export function NodeTraversal(props: Readonly<Props>): ReactNode {
  const { input, accent } = props;
  const walk = useTraversalWalk(props);
  const { effectiveFrame: frame, motion, color, state } = walk;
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
      <TraversalEdges
        frame={frame}
        accent={accent}
        motion={motion}
        nodes={input.nodes}
        edges={input.edges}
        trim={walk.trim}
        summary={walk.summary}
      />
      <TraversalRoute
        frame={frame}
        accent={accent}
        motion={motion}
        nodes={input.nodes}
        edges={input.edges}
        schedule={walk.schedule}
      />
      <TraversalNodes
        frame={frame}
        accent={accent}
        color={color}
        motion={motion}
        nodes={input.nodes}
        visitedIndices={state.visitedIndices}
      />
      <TraversalMarker state={state} node={walk.node} accent={accent} />
    </g>
  );
}
