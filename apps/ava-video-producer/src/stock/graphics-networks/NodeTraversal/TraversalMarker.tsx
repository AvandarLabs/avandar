import { SketchedShape } from "../../primitives/SketchedShape";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TraversalState } from "./getTraversalStateFromSchedule";
import type { ReactNode } from "react";

type NodeStyle = ReturnType<
  typeof GraphicThemeHooks.useGraphicProps<"Node", object>
>;

type Props = {
  state: TraversalState;
  node: NodeStyle;
  accent: string;
  strokeWidth: number;
  opacity: number;
};

/**
 * The walk's one active mark: docked on a node or traveling its edge. Its
 * halo ring sits a ring-spread beyond a visited core at full strength, a
 * mark no visited node carries, so the current dock reads at a glance
 * even on a node the walk visits twice.
 */
export function TraversalMarker({
  state,
  node,
  accent,
  strokeWidth,
  opacity,
}: Readonly<Props>): ReactNode {
  return (
    <g opacity={opacity} data-walk-marker="true">
      <g data-marker-halo="true">
        <SketchedShape
          shape={{
            kind: "circle",
            cx: state.marker.x,
            cy: state.marker.y,
            r: node.coreRadius + node.coreGrowth + node.ringSpread,
          }}
          profile={node.sketch}
          fill="none"
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </g>
      <circle
        data-active-marker="true"
        cx={state.marker.x}
        cy={state.marker.y}
        r={node.coreRadius + node.coreGrowth}
        fill={accent}
      />
    </g>
  );
}
