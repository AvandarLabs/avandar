import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { getDelayFromStagger } from "./getDelayFromStagger";
import { EDGE_CUE } from "./NodeTraversal.constants";
import { getSpanProgress } from "./traversalBoxHelpers";
import { TraversalShaft } from "./TraversalShaft";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getKeyedEdgesFromNodes } from "./getKeyedEdgesFromNodes";
import type { TraversalEdgesData } from "./NodeTraversal.types";
import type { TraversalEdgeLayout } from "./useTraversalLayout";
import type { ReactNode } from "react";

type Props = {
  options: Pick<TraversalEdgesData, "frame" | "motion">;
  layout: TraversalEdgeLayout;
  /** Whether the walk has docked across it and points it in the accent. */
  isDocked: boolean;
  edge: ReturnType<typeof GraphicThemeHooks.useGraphicProps<"Edge", object>>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  keyed: ReturnType<typeof getKeyedEdgesFromNodes>[number];
};

/** How much of an edge's shaft has drawn itself in, from 0 to 1. */
function _getDrawnShare({
  options: { frame, motion },
  edge,
  keyed,
}: Readonly<Pick<Props, "options" | "edge" | "keyed">>): number {
  const delay = getDelayFromStagger({
    index: keyed.stepOffset,
    stagger: motion.stagger.edge,
  });
  return Motion.ramp({
    frame,
    at: EDGE_CUE + delay,
    dur: motion.scale(edge.drawDuration),
    easing: motion.curve(edge.drawEasing),
  });
}

/**
 * One neutral directed edge, trimmed to both painted perimeters. Its shaft
 * draws itself in, and its arrowhead fades in only once the shaft's painted
 * end touches it, so a head never waits ahead of its line.
 */
export function TraversalEdge({
  options,
  layout,
  isDocked,
  edge,
  scales,
  keyed,
}: Readonly<Props>): ReactNode {
  const { segment, neutralHead } = layout;
  const drawn = _getDrawnShare({ options, edge, keyed });
  const stroke = {
    profile: edge.sketch,
    fill: "none",
    stroke: edge.color,
    strokeWidth: scales.stroke(edge.strokeWidth),
    strokeLinecap: edge.cap,
  };
  const headStart = neutralHead ? 1 - neutralHead.contact / segment.length : 1;
  return (
    <g data-traversal-edge={`${keyed.fromIndex}-${keyed.toIndex}`}>
      <TraversalShaft layout={layout} drawn={drawn} stroke={stroke} />
      {neutralHead && !isDocked ? (
        <g
          data-arrowhead="true"
          opacity={getSpanProgress({
            span: { start: headStart, end: 1 },
            drawn,
          })}
        >
          <SketchedShape
            shape={{ kind: "path", d: neutralHead.path }}
            {...stroke}
          />
        </g>
      ) : null}
    </g>
  );
}
