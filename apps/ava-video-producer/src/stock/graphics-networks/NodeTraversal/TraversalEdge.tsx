import { Motion } from "../../../motion";
import { DrawPath } from "../../graphics-common/DrawPath";
import { SketchedShape } from "../../primitives/SketchedShape";
import {
  getEdgeOffsetFromEdges,
  getTrimmedSegmentFromPoints,
  type TrimmedSegment,
} from "./getTrimmedSegmentFromPoints";
import {
  ARROWHEAD_HALF_WIDTH,
  ARROWHEAD_LENGTH,
  EDGE_CUE,
} from "./NodeTraversal.constants";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getKeyedEdgesFromNodes } from "./getKeyedEdgesFromNodes";
import type { TraversalEdgesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalEdgesData;

type EdgeStyle = ReturnType<
  typeof GraphicThemeHooks.useGraphicProps<"Edge", object>
>;

function _getArrowheadPath(segment: TrimmedSegment): string {
  const { direction, to } = segment;
  const back = {
    x: to.x - direction.x * ARROWHEAD_LENGTH,
    y: to.y - direction.y * ARROWHEAD_LENGTH,
  };
  const side = {
    x: -direction.y * ARROWHEAD_HALF_WIDTH,
    y: direction.x * ARROWHEAD_HALF_WIDTH,
  };
  return `M${back.x + side.x} ${back.y + side.y} L${to.x} ${to.y} L${back.x - side.x} ${back.y - side.y}`;
}

function _renderArrowhead({
  segment,
  edge,
  scales,
  opacity,
}: Readonly<{
  segment: TrimmedSegment;
  edge: EdgeStyle;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  opacity: number;
}>): ReactNode {
  if (segment.length < ARROWHEAD_LENGTH) {
    return null;
  }
  return (
    <g data-arrowhead="true" opacity={opacity}>
      <SketchedShape
        shape={{ kind: "path", d: _getArrowheadPath(segment) }}
        profile={edge.sketch}
        fill="none"
        stroke={edge.color}
        strokeWidth={scales.stroke(edge.strokeWidth)}
        strokeLinecap={edge.cap}
      />
    </g>
  );
}

type EdgeProps = Readonly<{
  options: Props;
  edge: EdgeStyle;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  keyed: ReturnType<typeof getKeyedEdgesFromNodes>[number];
}>;

/** One neutral directed edge, trimmed to both painted perimeters. */
export function TraversalEdge({
  options,
  edge,
  scales,
  keyed,
}: EdgeProps): ReactNode {
  const { from, to, fromIndex, toIndex, stepOffset } = keyed;
  const segment = getTrimmedSegmentFromPoints({
    from,
    to,
    trim: options.trim,
    offset: getEdgeOffsetFromEdges({
      edges: options.edges,
      fromIndex,
      toIndex,
    }),
  });
  const at = EDGE_CUE + stepOffset * options.motion.stagger.edge;
  const drawn = Motion.ramp({
    frame: options.frame,
    at,
    dur: options.motion.scale(edge.drawDuration),
    easing: options.motion.curve(edge.drawEasing),
  });
  return (
    <g data-traversal-edge={`${fromIndex}-${toIndex}`}>
      <DrawPath
        d={`M${segment.from.x} ${segment.from.y} L${segment.to.x} ${segment.to.y}`}
        frame={options.frame}
        at={at}
      />
      {_renderArrowhead({ segment, edge, scales, opacity: drawn })}
    </g>
  );
}
