import type { ResolvedVideoComponents } from "../../../videoTheme/videoTheme.types";

/**
 * Alphabetic baselines below a node, shared by drawing and slot producers.
 * Coordinates stay in the stock graphic's unscaled authored viewBox.
 */
export function getCircleNodeLabelPositions({
  x,
  y,
  nodeRadius,
  node,
}: Readonly<{
  x: number;
  y: number;
  nodeRadius: number;
  node: Pick<ResolvedVideoComponents["Node"], "labelOffset" | "detailOffset">;
}>): { x: number; labelY: number; detailY: number } {
  return {
    x,
    labelY: y + nodeRadius + node.labelOffset,
    detailY: y + nodeRadius + node.detailOffset,
  };
}
