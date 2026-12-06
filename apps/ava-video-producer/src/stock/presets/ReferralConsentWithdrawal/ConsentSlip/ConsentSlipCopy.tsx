import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { useConsentSlipPresentation } from "./useConsentSlipPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useConsentSlipPresentation>,
  "turn" | "permission" | "y" | "input" | "index" | "scales"
>;
/** Render the consent slip copy. */
export function ConsentSlipCopy(props: Readonly<Props>): ReactNode {
  const status = props.turn > 0.5 ? "withdrawn" : "permitted";
  // The text stays fixed while the slip turns, so use its settled box.
  const container = {
    left: 48,
    top: props.y,
    width: 460,
    height: 96,
    radius: props.scales.corner(5),
    stroke: 0.5,
  };
  return (
    <g opacity={Math.abs(2 * props.turn - 1)}>
      <LabelSlots
        fits={[
          {
            slotId: `permissions.${props.index}.recipient`,
            fieldPath: ["permissions", props.index, "recipient"],
            container,
          },
          {
            slotId: `permissions.${props.index}.status.${status}`,
            fieldPath: ["labels", status],
            container,
          },
        ]}
        labels={[
          [props.permission.recipient, 58, props.y + 18, 440, 12, 1],
          [props.input.labels[status], 58, props.y + 76, 440, 12, 1],
        ]}
      />
      {props.input.showPurpose ? (
        <LabelSlots
          fits={[
            {
              slotId: `permissions.${props.index}.purpose`,
              fieldPath: ["permissions", props.index, "purpose"],
              container,
            },
          ]}
          labels={[[props.permission.purpose, 58, props.y + 49, 440, 12, 1]]}
        />
      ) : undefined}
    </g>
  );
}
