import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useTransferLabelGeometry } from "../useTransferLabelGeometry";
import type { useTransferArtifactPresentation } from "./useTransferArtifactPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useTransferArtifactPresentation>,
  "artifact" | "x" | "y" | "showIdentityTabs" | "isCopy"
> & { radius: number; index: number };
/** Render the transfer artifact labels. */
export function TransferArtifactLabels(props: Readonly<Props>): ReactNode {
  const { index, isCopy, x, y, radius, artifact } = props;
  const variant = isCopy ? "copy" : "original";
  const geometry = {
    container: { left: x, top: y, width: 240, height: 80, radius, stroke: 0.5 },
    ...useTransferLabelGeometry(isCopy),
  };
  return (
    <LabelSlots
      fits={[
        {
          slotId: `artifacts.${index}.${variant}.label`,
          fieldPath: ["artifacts", index, "label"],
          ...geometry,
        },
        {
          slotId: `artifacts.${index}.${variant}.id`,
          fieldPath: ["artifacts", index, "id"],
          ...geometry,
        },
      ]}
      labels={[
        [artifact.label, x + 36, y + 15, 196, 14, 3],
        ...(props.showIdentityTabs
          ? [
              [artifact.id, x + 36, y + 62, 196, 12, 2] as [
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
