import { useId } from "react";
import { GraphLayout } from "../layout/GraphLayout";
import { SceneGeometry } from "../layout/SceneGeometry";
import { getEntranceFrame } from "./ringed/getEntranceFrame";
import { MOST_EDGE_WIDTH } from "./ringed/getPacketSizeFromStroke";
import { makeRingedColorsFromScene } from "./ringed/makeRingedColorsFromScene";
import { makeRingedEdgesFromGraph } from "./ringed/makeRingedEdgesFromGraph";
import { useGraphLook } from "./useGraphLook";
import type { useVideoTokens } from "../../videoTheme/videoThemeHelpers";
import type { Rect } from "../layout/SceneGeometry";
import type { GraphSceneProps } from "../scenes.types";
import type { GraphCanvas } from "./GraphCanvas/GraphCanvas";
import type { ComponentProps } from "react";

type CanvasProps = ComponentProps<typeof GraphCanvas>;
type GraphInput = GraphSceneProps &
  Required<
    Pick<
      GraphSceneProps,
      "width" | "height" | "traversal" | "revealAtFrame" | "packetStyle"
    >
  >;
/** Validates graph data before deriving normalized node geometry. */
function _getGraphLayoutFromScene(options: Readonly<GraphLayoutOptions>): {
  rects: Map<string, Rect>;
  indices: Map<string, number>;
  bounds: Rect;
} {
  const { nodes, edges, traversal, revealAtFrame, width, height, cardTitle } =
    options;
  GraphLayout.validateGraph({ nodes, edges, traversal });
  SceneGeometry.assertFrame({ value: revealAtFrame, name: "revealAtFrame" });
  const bounds = SceneGeometry.sceneBounds({
    width,
    height,
    hasHeading: Boolean(options.title || options.kicker),
  });
  const roles = { label: cardTitle, detail: cardTitle };
  const rects = new Map(
    nodes.map((node) => {
      return [node.id, GraphLayout.graphNodeRect({ node, bounds, roles })];
    }),
  );
  const indices = new Map(
    nodes.map((node, index) => {
      return [node.id, index];
    }),
  );
  return { rects, indices, bounds };
}

/** Edges, colors and entrance of a graph that draws its packets ringed. */
function _makeRingedState({
  input,
  look,
  ...layout
}: Readonly<{
  input: GraphInput;
  look: Pick<CanvasProps, "tokens" | "motion" | "fontSizes" | "edgeWidth"> & {
    staggerFrames: number;
  };
  rects: Map<string, Rect>;
  bounds: Rect;
}>): Pick<CanvasProps, "ringed" | "entranceFrame" | "edgeWidth"> {
  const { edges, frame } = input;
  if (input.packetStyle !== "ringed") {
    const { edgeWidth } = look;
    return { ringed: undefined, entranceFrame: frame, edgeWidth };
  }
  const { tokens, fontSizes } = look;
  const edgeWidth = Math.min(look.edgeWidth, MOST_EDGE_WIDTH);
  const labelTheme = { fontSizes, role: tokens.text.stage.sceneBody };
  return {
    ringed: {
      geometries: makeRingedEdgesFromGraph({
        ...layout,
        edges,
        edgeWidth,
        labelTheme,
      }),
      colors: makeRingedColorsFromScene(tokens.color.scene),
    },
    entranceFrame: getEntranceFrame({ ...input, ...look }),
    edgeWidth,
  };
}

/** Keeps graph validation and renderer hook reads in their original order. */
export function useGraphSceneState({
  input,
}: Readonly<{ input: GraphInput }>): CanvasProps {
  const markerId = `arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const look = useGraphLook();
  const { rects, indices, bounds } = _getGraphLayoutFromScene({
    ...input,
    cardTitle: look.cardTitle,
  });
  return {
    ...input,
    ...look,
    ..._makeRingedState({ input, look, rects, bounds }),
    rects,
    indices,
    markerId,
  };
}

type GraphLayoutOptions = Pick<
  GraphSceneProps,
  "nodes" | "edges" | "title" | "kicker"
> & {
  traversal: NonNullable<GraphSceneProps["traversal"]>;
  revealAtFrame: number;
  width: number;
  height: number;
  cardTitle: ReturnType<typeof useVideoTokens>["text"]["stage"]["cardTitle"];
};
