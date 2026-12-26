import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { ReactNode } from "react";

type Props = { index: number; fraction: string; name: string };

/** Fits the name and sampling fraction painted by StratumRegion. */
export function StratumLabels({
  index,
  fraction,
  name,
}: Readonly<Props>): ReactNode {
  const x = 60 + index * 230;
  return (
    <LabelSlots
      fits={[
        {
          slotId: `strata.${index}.label`,
          fieldPath: ["strata", index, "label"],
        },
        {
          slotId: `strata.${index}.fraction`,
          fieldPath: ["selectedSiteIds"],
        },
      ]}
      labels={[
        [name, x, 88, 195, 12, 3],
        [fraction, x, 145, 180, 20, 1],
      ]}
    />
  );
}
