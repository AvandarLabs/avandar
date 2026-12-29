import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphEdge, GraphNode } from "../../scenes.types";
import { prop } from "@avandar/utils";

/** Lands the entrance on its last frame in spite of rounding. */
const ROUNDING = 1e-6;

/** The frame the last card, word and line of a graph has arrived on. */
function _getEntranceEnd({
  nodes,
  revealAtFrame,
  staggerFrames,
  motion,
}: Readonly<{
  nodes: readonly GraphNode[];
  revealAtFrame: number;
  staggerFrames: number;
  motion: VideoMotion;
}>): number {
  return Math.max(
    ...nodes.map(({ items = [] }, index) => {
      const cardAt = revealAtFrame + index * staggerFrames;
      const lastItemAt =
        cardAt +
        motion.panel +
        Math.max(0, items.length - 1) * staggerFrames * 2;
      return Math.max(
        lastItemAt + motion.entrance.duration,
        cardAt + motion.panel + motion.sheet,
      );
    }),
  );
}

/**
 * The frame at which a graph with ringed packets samples its entrance. The
 * first packet sets out from cards whose words are complete, so an entrance
 * that a slow theme draws out past that frame runs faster, all of it alike.
 * An entrance that has the time runs as the theme says.
 */
export function getEntranceFrame({
  frame,
  edges,
  ...entrance
}: Readonly<
  Parameters<typeof _getEntranceEnd>[0] & {
    frame: number;
    edges: readonly GraphEdge[];
  }
>): number {
  const { revealAtFrame } = entrance;
  const firstPacketFrame = Math.min(
    ...edges.flatMap(({ packets = [] }) => {
      return packets.map(prop("atFrame"));
    }),
  );
  const needed = _getEntranceEnd(entrance) - revealAtFrame;
  const given = firstPacketFrame - 1 - revealAtFrame;
  const hasTime = needed <= given;
  if (hasTime || given <= 0 || !Number.isFinite(needed)) {
    return frame;
  }
  const rate = (needed / given) * (1 + ROUNDING);
  return revealAtFrame + (frame - revealAtFrame) * rate;
}
