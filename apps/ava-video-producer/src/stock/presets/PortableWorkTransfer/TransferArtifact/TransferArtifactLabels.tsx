import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { useTransferArtifactPresentation } from "./useTransferArtifactPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useTransferArtifactPresentation>,
  "artifact" | "x" | "y" | "showIdentityTabs" | "isCopy"
> & { radius: number; index: number };
/** Render the transfer artifact labels. */
export function TransferArtifactLabels(props: Readonly<Props>): ReactNode {
  const { index, isCopy, x, y, radius } = props;
  const variant = isCopy ? "copy" : "original";
  const container = {
    left: x,
    top: y,
    width: 240,
    height: 80,
    radius,
    stroke: 0.5,
  };
  return (
    <LabelSlots
      fits={[
        {
          slotId: `artifacts.${index}.${variant}.label`,
          fieldPath: ["artifacts", index, "label"],
          container,
        },
        {
          slotId: `artifacts.${index}.${variant}.id`,
          fieldPath: ["artifacts", index, "id"],
          container,
        },
      ]}
      labels={[
        [props.artifact.label, props.x + 36, props.y + 15, 196, 14, 3],
        ...(props.showIdentityTabs
          ? [
              [props.artifact.id, props.x + 36, props.y + 62, 196, 12, 2] as [
                string,
                number,
                number,
                number,
                12,
                number,
              ],
            ]
          : []),
      ]}
    />
  );
}
