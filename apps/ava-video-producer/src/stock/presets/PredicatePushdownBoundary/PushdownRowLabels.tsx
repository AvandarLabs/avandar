import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { PushdownLiteral } from "./PushdownLiteral";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  rowSlot: string;
  rowIndex: number;
  x: number;
  y: number;
  container: TextFitContainer;
};

/** Measures both row labels inside the same moving card. */
export function PushdownRowLabels({
  row,
  rowSlot,
  rowIndex,
  x,
  y,
  container,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <PushdownLiteral
        fit={{
          slotId: `${rowSlot}.id`,
          fieldPath: ["rows", rowIndex, "id"],
          container,
        }}
        value={row.id}
        x={x}
        y={y - 5}
      />
      <LabelSlots
        fits={[
          {
            slotId: `${rowSlot}.value`,
            fieldPath: ["rows", rowIndex, "value"],
            container,
          },
        ]}
        labels={[[String(row.value), x, y + 10, 316, 12, 1]]}
      />
    </>
  );
}
