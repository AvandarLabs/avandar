import type { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import type { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import type {
  useVideoTheme,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import type { Rect } from "../../layout/SceneGeometry";
import type { GraphSceneProps } from "../../scenes.types";
import type { RingedGraph } from "../ringed/ringedGraph.types";

/** What the canvas of a graph is drawn from. */
export type GraphCanvasProps = {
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

/** The same for one layer of it, with the size of the canvas as one. */
export type GraphLayerProps = Omit<GraphCanvasProps, "width" | "height"> & {
  size: Pick<GraphCanvasProps, "width" | "height">;
};
