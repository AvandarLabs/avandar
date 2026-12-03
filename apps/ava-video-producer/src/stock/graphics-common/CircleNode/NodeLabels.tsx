import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { Text } from "../Text";
import { getCircleNodeLabelPositions } from "./getCircleNodeLabelPositions";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Props as NodeProps, NodeRingsData } from "./CircleNode.types";
import type { ReactNode } from "react";

type Props = Pick<
  NodeProps,
  "x" | "y" | "label" | "detail" | "textSlots" | "fit"
> &
  Pick<NodeRingsData, "nodeRadius" | "node">;
function _getFit(
  props: Readonly<Props>,
  roleName: "label" | "detail",
): TextFitHint | undefined {
  return props.fit
    ? {
        slotId: `${props.fit.slotIdPrefix}.${roleName}`,
        fieldPath: [...props.fit.fieldPrefix, roleName],
        width: roleName === "label" ? 150 : 170,
        classicReference: {
          fontId: "arial",
          fontSize: roleName === "label" ? 18 : 12,
        },
      }
    : undefined;
}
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
        fit={
          props.textSlots?.label
            ? getFitFromSlot(props.textSlots.label)
            : _getFit(props, "label")
        }
      >
        {props.label}
      </Text>
      {props.detail ? (
        <Text
          role="detail"
          x={position.x}
          y={position.detailY}
          anchor="middle"
          fit={
            props.textSlots?.detail
              ? getFitFromSlot(props.textSlots.detail)
              : _getFit(props, "detail")
          }
        >
          {props.detail}
        </Text>
      ) : null}
    </>
  );
}
