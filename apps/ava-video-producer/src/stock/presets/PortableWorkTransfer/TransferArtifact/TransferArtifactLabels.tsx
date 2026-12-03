import { TransferCheckedText } from "../TransferCheckedText";
import type { useTransferArtifactPresentation } from "./useTransferArtifactPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useTransferArtifactPresentation>,
  "index" | "x" | "isCopy" | "showIdentityTabs"
>;
/** Render the transfer artifact labels. */
export function TransferArtifactLabels({
  index,
  x,
  isCopy,
  showIdentityTabs,
}: Readonly<Props>): ReactNode {
  const variant = isCopy ? "copy" : "original";
  return (
    <g>
      <TransferCheckedText
        slotId={`artifacts.${index}.${variant}.label`}
        x={x + 36}
      />
      {showIdentityTabs ? (
        <TransferCheckedText
          slotId={`artifacts.${index}.${variant}.id`}
          x={x + 36}
        />
      ) : null}
    </g>
  );
}
