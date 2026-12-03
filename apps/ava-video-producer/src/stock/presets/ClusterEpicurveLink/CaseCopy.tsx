import { ClusterCheckedFitLabel } from "./ClusterCheckedFitLabel";
import type { ReactNode } from "react";

const COPY_SLOT_IDS = [
  "copy.context",
  "copy.map",
  "copy.curve",
  "copy.selected",
  "copy.total",
  "copy.unit",
  "counts.selected",
  "counts.total",
] as const;

/** Fixed headings distinguish the investigation count from the complete set. */
export function CaseCopy(): ReactNode {
  return (
    <g>
      {COPY_SLOT_IDS.map((slotId) => {
        return <ClusterCheckedFitLabel key={slotId} slotId={slotId} />;
      })}
    </g>
  );
}
