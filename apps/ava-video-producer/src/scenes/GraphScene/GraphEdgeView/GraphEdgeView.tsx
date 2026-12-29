import { GraphLayout } from "../../layout/GraphLayout";
import { GraphEdgeArtwork } from "./GraphEdgeArtwork/GraphEdgeArtwork";
import type { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import type { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import type {
  useVideoTheme,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import type { Rect } from "../../layout/SceneGeometry";
import type { GraphSceneProps, GraphEdge } from "../../scenes.types";
import type { RingedGraph } from "../ringed/ringedGraph.types";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  frame: number;
  tokens: ReturnType<typeof useVideoTokens>;
  motion: ReturnType<typeof useVideoMotion>;
  scales: ReturnType<typeof useVideoShapeScales>;
  scene: ReturnType<typeof useVideoTokens>["color"]["scene"];
  traversal: NonNullable<GraphSceneProps["traversal"]>;
  revealAtFrame: number;
  edge: GraphEdge;
  rects: Map<string, Rect>;
  indices: Map<string, number>;
  markerId: string;
  fontSizes: ReturnType<typeof useVideoTheme>["mantine"]["fontSizes"];
  edgeWidth: number;
  staggerFrames: number;
  entranceFrame: number;
  ringed: RingedGraph | undefined;
};
type EdgeGeometry = Pick<
  ComponentProps<typeof GraphEdgeArtwork>,
  "start" | "end" | "path" | "labelWidth" | "ringedEdge"
>;
/** Endpoint routing, path text and label extent for one graph connector. */
function _getEdgeGeometry({
  edge,
  rects,
  tokens,
  fontSizes,
  ringed,
}: Readonly<
  Pick<Props, "edge" | "rects" | "tokens" | "fontSizes" | "ringed">
>): EdgeGeometry {
  const ringedEdge = ringed?.geometries.get(edge.id);
  if (ringedEdge) {
    const [start, end] = [ringedEdge.start.point, ringedEdge.end.point];
    return {
      start,
      end,
      path: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
      labelWidth: ringedEdge.label?.width ?? 0,
      ringedEdge,
    };
  }
  const { start, end } = GraphLayout.offsetEdgeEndpoints({
    from: rects.get(edge.from)!,
    to: rects.get(edge.to)!,
    offset: edge.offset ?? 0,
  });
  const path = `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
  const labelWidth = GraphLayout.getEdgeLabelWidth({
    label: edge.label,
    fontSizes,
    text: tokens.text,
  });

  return { start, end, path, labelWidth, ringedEdge };
}

/** Samples endpoint geometry, reveal and traversal for one edge. */
function _makeGraphEdgeStateFromEdge(
  props: Readonly<Props>,
): ComponentProps<typeof GraphEdgeArtwork> {
  const { edge, frame, rects, indices, revealAtFrame, motion, traversal } =
    props;
  const geometry = _getEdgeGeometry({
    edge,
    rects,
    tokens: props.tokens,
    fontSizes: props.fontSizes,
    ringed: props.ringed,
  });
  const revealAt =
    revealAtFrame +
    Math.max(indices.get(edge.from)!, indices.get(edge.to)!) *
      props.staggerFrames +
    motion.panel;
  const reveal = motion.ramp(
    props.entranceFrame,
    revealAt,
    motion.sheet,
    motion.reveal.easing,
  );
  const highlight = GraphLayout.edgeHighlight({
    frame,
    edge,
    traversal,
    motion,
  });
  return { ...props, ...geometry, reveal, highlight };
}

/** Renders one graph edge view. */
export function GraphEdgeView({
  edge,
  ...context
}: Readonly<Props>): ReactNode {
  const content = _makeGraphEdgeStateFromEdge({ edge, ...context });
  return <GraphEdgeArtwork {...content} />;
}
