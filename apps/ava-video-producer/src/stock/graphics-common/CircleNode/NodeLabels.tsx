import { Text } from "../Text";
import { getCircleNodeLabelPositions } from "./getCircleNodeLabelPositions";
import type { Props as NodeProps, NodeRingsData } from "./CircleNode.types";
import type { ReactNode } from "react";

type Props = Pick<NodeProps, "x" | "y" | "label" | "detail" | "textSlots"> &
  Pick<NodeRingsData, "nodeRadius" | "node">;
/** Renders CircleNode's label and optional detail below its core. */
export function NodeLabels(props: Readonly<Props>): ReactNode {
  const position = getCircleNodeLabelPositions(props);
  return (
    <>
      <Text
        role="label"
        x={position.x}
        y={position.labelY}
        anchor="middle"
        slotContext={props.textSlots?.label}
      >
        {props.label}
      </Text>
      {props.detail ? (
        <Text
          role="detail"
          x={position.x}
          y={position.detailY}
          anchor="middle"
          slotContext={props.textSlots?.detail}
        >
          {props.detail}
        </Text>
      ) : null}
    </>
  );
}
