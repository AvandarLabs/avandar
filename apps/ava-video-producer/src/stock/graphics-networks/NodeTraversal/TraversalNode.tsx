import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { getCircleNodeLabelPositions } from "../../graphics-common/CircleNode/getCircleNodeLabelPositions";
import { NodeRings } from "../../graphics-common/CircleNode/NodeRings";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRAVERSAL_ARRIVAL_CUE } from "./NodeTraversal.constants";
import { TraversalText } from "./TraversalText";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { TraversalNodesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalNodesData["nodes"][number] & {
  frame: number;
  index: number;
  accent: string;
  active: number;
};

const CLASSIC_REFERENCES = {
  label: { fontId: "arial", fontSize: 18, width: 150 },
  detail: { fontId: "arial", fontSize: 12, width: 170 },
} as const;

function getLabelFit({
  index,
  field,
}: Readonly<{
  index: number;
  field: keyof typeof CLASSIC_REFERENCES;
}>): TextFitHint {
  const classicReference = CLASSIC_REFERENCES[field];
  return {
    slotId: `nodes.${index}.${field}`,
    fieldPath: ["nodes", index, field],
    width: classicReference.width,
    classicReference,
  };
}

/** Paints the authored traversal node and its separately bounded labels. */
export function TraversalNode({
  x,
  y,
  label,
  detail,
  frame,
  index,
  accent,
  active,
}: Readonly<Props>): ReactNode {
  const node = GraphicThemeHooks.useGraphicProps({ name: "Node", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const nodeRadius = node.radiusLg;
  const nodeGeometry = { x, y, nodeRadius, node };
  const { labelY, detailY } = getCircleNodeLabelPositions(nodeGeometry);
  const center = { cx: x, cy: y };
  const coreRadius = node.coreRadius + active * node.coreGrowth;
  return (
    <Arrive {...{ frame, index }} at={TRAVERSAL_ARRIVAL_CUE}>
      <NodeRings {...{ x, y, accent, active, node, scales, nodeRadius }} />
      <circle {...center} r={coreRadius} fill={accent} />
      <TraversalText
        {...{ frame, index, x }}
        y={labelY}
        role="label"
        anchor="middle"
        fit={getLabelFit({ index, field: "label" })}
      >
        {label}
      </TraversalText>
      {detail ? (
        <TraversalText
          {...{ frame, index, x }}
          y={detailY}
          role="detail"
          anchor="middle"
          fit={getLabelFit({ index, field: "detail" })}
        >
          {detail}
        </TraversalText>
      ) : null}
    </Arrive>
  );
}
