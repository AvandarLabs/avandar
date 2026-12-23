import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TraversalState } from "./getTraversalStateFromSchedule";
import type { ReactNode } from "react";

type NodeStyle = ReturnType<
  typeof GraphicThemeHooks.useGraphicProps<"Node", object>
>;

/** The walk's one active mark: docked on a node or traveling its edge. */
export function TraversalMarker({
  state,
  node,
  accent,
}: Readonly<{
  state: TraversalState;
  node: NodeStyle;
  accent: string;
}>): ReactNode {
  return (
    <circle
      data-active-marker="true"
      cx={state.marker.x}
      cy={state.marker.y}
      r={node.coreRadius + node.coreGrowth}
      fill={accent}
    />
  );
}
