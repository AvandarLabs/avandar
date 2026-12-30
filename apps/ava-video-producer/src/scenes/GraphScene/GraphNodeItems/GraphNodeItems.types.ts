import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { GraphNode } from "../../scenes.types";

/** Inputs accepted by props. */
export type Props = {
  node: GraphNode;
  frame: number;
  at: number;
  /** Frames between the cards. Items follow each other twice as far apart. */
  staggerFrames: number;
  motion: VideoMotion;
  color: string;
  role?: Readonly<ResolvedTypeStyle>;
};
