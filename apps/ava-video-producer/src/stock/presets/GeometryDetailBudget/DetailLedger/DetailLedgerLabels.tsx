import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { Input } from "../GeometryDetailBudget.schema";
import type { ReactNode } from "react";

/** Renders the fixed count and unit captions used by DetailLedger. */
export function DetailLedgerLabels({
  labels,
}: Readonly<Pick<Input, "labels">>): ReactNode {
  return (
    <LabelSlots
      fits={[
        { slotId: "labels.kept", fieldPath: ["labels", "kept"] },
        { slotId: "labels.removed", fieldPath: ["labels", "removed"] },
        { slotId: "labels.unit", fieldPath: ["labels", "unit"] },
      ]}
      labels={[
        [labels.kept, 480, 206, 340, 16, 3],
        [labels.removed, 480, 270, 340, 16, 3],
        [labels.unit, 480, 334, 420, 14, 2],
      ]}
    />
  );
}
