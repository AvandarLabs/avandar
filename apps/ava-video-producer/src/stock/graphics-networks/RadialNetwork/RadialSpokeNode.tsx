import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { getCircleNodeLabelPositions } from "../../graphics-common/CircleNode/getCircleNodeLabelPositions";
import { NodeRings } from "../../graphics-common/CircleNode/NodeRings";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RADIAL_ARRIVAL_CUE } from "./RadialNetwork.constants";
import { RadialText } from "./RadialText";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  label: string;
  frame: number;
  index: number;
  accent: string;
  active: number;
};

function _getSpokeLabelFit(index: number): TextFitHint {
  return {
    slotId: `spokes.${index}`,
    fieldPath: ["spokes", index],
    width: 140,
    classicReference: { fontId: "arial", fontSize: 18, width: 140 },
  };
}

/** Draws a spoke node with the radial preset's label budget. */
export function RadialSpokeNode({
  x,
  y,
  label,
  frame,
  index,
  accent,
  active,
}: Readonly<Props>): ReactNode {
  const node = GraphicThemeHooks.useGraphicProps({ name: "Node", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const nodeRadius = node.radiusXs;
  const position = getCircleNodeLabelPositions({ x, y, nodeRadius, node });
  return (
    <Arrive frame={frame} index={index} at={RADIAL_ARRIVAL_CUE}>
      <NodeRings {...{ x, y, accent, active, node, scales, nodeRadius }} />
      <circle
        cx={x}
        cy={y}
        r={node.coreRadius + active * node.coreGrowth}
        fill={accent}
      />
      <RadialText
        {...{ frame, index }}
        role="label"
        x={position.x}
        y={position.labelY}
        anchor="middle"
        fit={_getSpokeLabelFit(index)}
      >
        {label}
      </RadialText>
    </Arrive>
  );
}
