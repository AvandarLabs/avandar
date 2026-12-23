import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { EDGE_CUE } from "./NodeTraversal.constants";
import { getSpanProgress } from "./traversalBoxes";
import { TraversalShaft } from "./TraversalShaft";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getKeyedEdgesFromNodes } from "./getKeyedEdgesFromNodes";
import type { TraversalEdgesData } from "./NodeTraversal.types";
import type { TraversalEdgeLayout } from "./useTraversalLayout";
import type { ReactNode } from "react";

type Props = Readonly<{
  options: Pick<TraversalEdgesData, "frame" | "motion">;
  layout: TraversalEdgeLayout;
  /** Whether the walk has docked across it and points it in the accent. */
  isDocked: boolean;
  edge: ReturnType<typeof GraphicThemeHooks.useGraphicProps<"Edge", object>>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  keyed: ReturnType<typeof getKeyedEdgesFromNodes>[number];
}>;

/**
 * One neutral directed edge, trimmed to both painted perimeters. Its shaft
 * draws itself in, and its arrowhead fades in only while the shaft runs the
 * arrowhead's own length, so a head never waits ahead of its line.
 */
export function TraversalEdge({
  options,
  layout,
  isDocked,
  edge,
  scales,
  keyed,
}: Props): ReactNode {
  const { segment, neutralHead } = layout;
  const drawn = Motion.ramp({
    frame: options.frame,
    at: EDGE_CUE + keyed.stepOffset * options.motion.stagger.edge,
    dur: options.motion.scale(edge.drawDuration),
    easing: options.motion.curve(edge.drawEasing),
  });
  const stroke = {
    profile: edge.sketch,
    fill: "none",
    stroke: edge.color,
    strokeWidth: scales.stroke(edge.strokeWidth),
    strokeLinecap: edge.cap,
  };
  const headStart = neutralHead ? 1 - neutralHead.length / segment.length : 1;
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
