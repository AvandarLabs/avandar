import { GraphEdgeView } from "../GraphEdgeView/GraphEdgeView";
import { GraphNodeView } from "../GraphNodeView/GraphNodeView";
import { PacketArrivals } from "../ringed/PacketArrivals";
import { RingedPackets } from "../ringed/RingedPackets";
import css from "./GraphCanvas.module.css";
import type { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import type { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import type {
  useVideoTheme,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import type { Rect } from "../../layout/SceneGeometry";
import type { GraphSceneProps } from "../../scenes.types";
import type { RingedGraph } from "../ringed/ringedGraph.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  width: number;
  height: number;
  tokens: ReturnType<typeof useVideoTokens>;
  motion: ReturnType<typeof useVideoMotion>;
  scales: ReturnType<typeof useVideoShapeScales>;
  spacing: ReturnType<typeof useVideoTheme>["mantine"]["spacing"];
  scene: ReturnType<typeof useVideoTokens>["color"]["scene"];
  cardTitle: ReturnType<typeof useVideoTokens>["text"]["stage"]["cardTitle"];
  nodes: GraphSceneProps["nodes"];
  edges: GraphSceneProps["edges"];
  traversal: NonNullable<GraphSceneProps["traversal"]>;
  revealAtFrame: number;
  rects: Map<string, Rect>;
  indices: Map<string, number>;
  markerId: string;
  fontSizes: ReturnType<typeof useVideoTheme>["mantine"]["fontSizes"];
  edgeWidth: number;
  nodeBorderWidth: number;
  staggerFrames: number;
  entranceFrame: number;
  /** Set for a graph whose packets are ringed. */
  ringed: RingedGraph | undefined;
};

type LayerProps = Omit<Props, "width" | "height"> &
  Readonly<{ size: Pick<Props, "width" | "height"> }>;

/** The lines of a graph with their labels and packets, under its cards. */
function _EdgeLayer({ size, ...content }: LayerProps): ReactNode {
  const { edges, markerId, ringed } = content;
  const scene = ringed?.colors.edges ?? content.scene;
  return (
    <svg aria-hidden="true" {...size} className={css.graphCanvassvg1}>
      <defs>
        <marker
          id={markerId}
          markerWidth="8"
          markerHeight="8"
          refX="7"
          refY="4"
          orient="auto"
          markerUnits="strokeWidth"
        >
          <path d="M 0 0 L 8 4 L 0 8 z" fill={scene.mutedForeground} />
        </marker>
      </defs>
      {edges.map((edge) => {
        return (
          <GraphEdgeView key={edge.id} edge={edge} {...content} scene={scene} />
        );
      })}
      {ringed ? (
        <RingedPackets
          {...content}
          geometries={ringed.geometries}
          colors={scene}
          sketch={content.tokens.sketch.shape}
        />
      ) : null}
    </svg>
  );
}

/** What a graph with ringed packets draws over its cards. */
function _ArrivalLayer({ size, ...content }: LayerProps): ReactNode {
  const { ringed, spacing, tokens } = content;
  if (!ringed) {
    return null;
  }
  return (
    <svg aria-hidden="true" {...size} className={css.graphCanvassvg1}>
      <PacketArrivals
        {...content}
        ringed={ringed}
        sketch={tokens.sketch.shape}
        cardPadding={Number.parseFloat(spacing.xs)}
      />
    </svg>
  );
}

/** Renders graph canvas. */
export function GraphCanvas({
  width,
  height,
  ...content
}: Readonly<Props>): ReactNode {
  const { nodes, ringed } = content;
  const size = { width, height };
  return (
    <>
      <_EdgeLayer {...content} size={size} />
      {nodes.map((node, index) => {
        const colors =
          ringed?.colors[node.frame === "ticks" ? "ticks" : "card"];
        return (
          <GraphNodeView
            key={node.id}
            node={node}
            index={index}
            {...content}
            scene={colors ?? content.scene}
          />
        );
      })}
      <_ArrivalLayer {...content} size={size} />
    </>
  );
}
