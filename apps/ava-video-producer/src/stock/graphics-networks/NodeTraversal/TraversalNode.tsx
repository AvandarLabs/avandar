import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { NodeRings } from "../../graphics-common/CircleNode/NodeRings";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRAVERSAL_ARRIVAL_CUE } from "./NodeTraversal.constants";
import { TraversalNodeLabels } from "./TraversalNodeLabels";
import type { NodeLabelPlacement } from "./getLabelPlacementsFromNodes";
import type { TraversalNodesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalNodesData["nodes"][number] & {
  frame: number;
  index: number;
  placement: NodeLabelPlacement;
  accent: string;
  active: number;
  visited: boolean;
};

/** Paints the authored traversal node and its separately bounded labels. */
export function TraversalNode({
  x,
  y,
  label,
  detail,
  frame,
  index,
  placement,
  accent,
  active,
  visited,
}: Readonly<Props>): ReactNode {
  const node = GraphicThemeHooks.useGraphicProps({ name: "Node", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const nodeRadius = node.radiusLg;
  const center = { cx: x, cy: y };
  const coreRadius = node.coreRadius + active * node.coreGrowth;
  return (
    <Arrive {...{ frame, index }} at={TRAVERSAL_ARRIVAL_CUE}>
      <g data-traversal-node={index} data-visited={visited}>
        <NodeRings {...{ x, y, accent, active, node, scales, nodeRadius }} />
        <circle {...center} r={coreRadius} fill={accent} />
        <TraversalNodeLabels
          frame={frame}
          index={index}
          placement={placement}
          label={label}
          detail={detail}
        />
      </g>
    </Arrive>
  );
}
