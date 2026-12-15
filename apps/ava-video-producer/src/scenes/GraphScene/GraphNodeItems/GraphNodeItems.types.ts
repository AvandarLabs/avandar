import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphNode } from "../../scenes.types";

/** Inputs accepted by props. */
export type Props = {
  node: GraphNode;
  frame: number;
  at: number;
  motion: VideoMotion;
  color: string;
};
