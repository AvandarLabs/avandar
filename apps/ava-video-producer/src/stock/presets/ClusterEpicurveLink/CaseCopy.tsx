import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./ClusterEpicurveLink.schema";
import type { ReactNode } from "react";
/** Inputs for CaseCopy. */
type Props = { input: Input };

/** Fixed headings distinguish the investigation count from the complete set. */
export function CaseCopy({ input }: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      fits={[
        { slotId: "copy.context", fieldPath: ["copy", "context"] },
        { slotId: "copy.map", fieldPath: ["copy", "map"] },
        { slotId: "copy.curve", fieldPath: ["copy", "curve"] },
        { slotId: "copy.selected", fieldPath: ["copy", "selected"] },
        { slotId: "copy.total", fieldPath: ["copy", "total"] },
        { slotId: "copy.unit", fieldPath: ["copy", "unit"] },
        { slotId: "counts.selected", fieldPath: ["investigationCaseIds"] },
        { slotId: "counts.total", fieldPath: ["cases"] },
      ]}
      labels={[
        [input.copy.context, 40, 36, 880, 18, 2],
        [input.copy.map, 40, 80, 285, 12, 4],
        [input.copy.curve, 345, 80, 280, 12, 4],
        [input.copy.selected, 40, 496, 290, 12, 4],
        [input.copy.total, 350, 496, 290, 12, 4],
        [input.copy.unit, 660, 496, 290, 12, 4],
        [String(input.investigationCaseIds.length), 40, 580, 150, 28, 1],
        [String(input.cases.length), 350, 580, 150, 28, 1],
      ]}
    />
  );
}
