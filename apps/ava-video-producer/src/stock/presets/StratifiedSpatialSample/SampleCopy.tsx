import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SampleTotals } from "./SampleTotals";
import type { Input } from "./StratifiedSpatialSample.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Captions and aggregate quantities retain the eligible sampling frame. */
export function SampleCopy({ input, frame }: Readonly<Props>): ReactNode {
  const selectedCount = input.selectedSiteIds.length;
  const eligibleCount = input.sites.length;
  return (
    <g>
      <LabelSlots
        fits={[
          { slotId: "copy.context", fieldPath: ["copy", "context"] },
          { slotId: "copy.selected", fieldPath: ["copy", "selected"] },
          { slotId: "copy.eligible", fieldPath: ["copy", "eligible"] },
          { slotId: "copy.unsampled", fieldPath: ["copy", "unsampled"] },
          { slotId: "copy.unit", fieldPath: ["copy", "unit"] },
        ]}
        labels={[
          [input.copy.context, 40, 36, 880, 18, 2],
          [input.copy.selected, 40, 490, 290, 12, 3],
          [input.copy.eligible, 350, 490, 290, 12, 3],
          [input.copy.unsampled, 660, 490, 290, 12, 3],
          [input.copy.unit, 40, 578, 880, 12, 1],
        ]}
      />
      <SampleTotals
        frame={frame}
        counts={[selectedCount, eligibleCount, eligibleCount - selectedCount]}
      />
    </g>
  );
}
