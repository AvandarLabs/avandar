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

type FitOptions = {
  fit: Props["fit"];
  roleName: "label" | "detail";
};

function _getFit({
  fit,
  roleName,
}: Readonly<FitOptions>): TextFitHint | undefined {
  return fit
    ? {
        slotId: `${fit.slotIdPrefix}.${roleName}`,
        fieldPath: [...fit.fieldPrefix, roleName],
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
            : _getFit({ fit: props.fit, roleName: "label" })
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
              : _getFit({ fit: props.fit, roleName: "detail" })
          }
        >
          {props.detail}
        </Text>
      ) : null}
    </>
  );
}
