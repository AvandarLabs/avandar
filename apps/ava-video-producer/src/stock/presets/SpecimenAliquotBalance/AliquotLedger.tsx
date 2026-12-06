import { FitText } from "../../primitives/FitText/FitText";
import { LedgerValue, type LedgerRow } from "./LedgerValue";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input; transferred: number; totalTransfer: number };
/** Source identity, tube count and material are independent quantities. */
export function AliquotLedger({
  input,
  transferred,
  totalTransfer,
}: Readonly<Props>): ReactNode {
  const rows: readonly LedgerRow[] = [
    { field: "source", value: 1 },
    { field: "tubes", value: input.aliquots.length + 1 },
    { field: "parentVolume", value: input.parent.volume },
    { field: "transferred", value: transferred, range: [0, totalTransfer] },
    {
      field: "remainder",
      value: input.parent.volume - transferred,
      range: [input.parent.volume - totalTransfer, input.parent.volume],
    },
  ];
  return (
    <g>
      {rows.map((row, index) => {
        const y = 112 + index * 88;
        return (
          <g key={row.field}>
            <FitText
              text={input.copy[row.field]}
              fit={{
                slotId: `copy.${row.field}`,
                fieldPath: ["copy", row.field],
              }}
              x={755}
              y={y}
              width={175}
              fontSize={12}
              maxLines={5}
              breakLongWords
              normalizeWhitespace
            />
            <LedgerValue row={row} y={y} />
          </g>
        );
      })}
    </g>
  );
}
