import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { LedgerValue, type LedgerRow } from "./LedgerValue";
import { ALIQUOT_COLUMNS, type AliquotLayout } from "./useAliquotLayout";
import type { AnimatedVolume } from "./getAliquotAnimation";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  transferred: AnimatedVolume;
  remainder: AnimatedVolume;
  layout: AliquotLayout["ledger"];
};

function _getLedgerRows({
  input,
  transferred,
  remainder,
}: Readonly<Omit<Props, "layout">>): readonly LedgerRow[] {
  return [
    { field: "source", value: 1, fieldPath: ["parent"] },
    {
      field: "tubes",
      value: input.aliquots.length + 1,
      fieldPath: ["aliquots"],
    },
    {
      field: "parentVolume",
      value: input.parent.volume,
      fieldPath: ["parent", "volume"],
    },
    { field: "transferred", value: transferred, fieldPath: ["aliquots"] },
    { field: "remainder", value: remainder, fieldPath: ["aliquots"] },
  ];
}

/** Source identity, tube count and material are independent quantities. */
export function AliquotLedger({
  layout,
  ...figures
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {_getLedgerRows(figures).map((row, index) => {
        const y = layout.y + index * layout.pitch;
        return (
          <g key={row.field}>
            <LabelInRoom
              {...ALIQUOT_COLUMNS.ledger}
              text={figures.input.copy[row.field]}
              fit={{
                slotId: `copy.${row.field}`,
                fieldPath: ["copy", row.field],
              }}
              x={layout.labelX}
              y={y}
              bottom={y + layout.pitch - ALIQUOT_COLUMNS.ledger.fontSize - 5}
            />
            <g data-ledger-value={row.field}>
              <LedgerValue row={row} x={layout.valueX} y={y} />
            </g>
          </g>
        );
      })}
    </g>
  );
}
