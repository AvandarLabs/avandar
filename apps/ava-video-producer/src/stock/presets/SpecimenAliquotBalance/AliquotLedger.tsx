import { FitText } from "../../primitives/FitText/FitText";
import { LedgerValue, type LedgerRow } from "./LedgerValue";
import type { AnimatedVolume } from "./getAliquotAnimation";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  transferred: AnimatedVolume;
  remainder: AnimatedVolume;
};

function _getLedgerRows({
  input,
  transferred,
  remainder,
}: Readonly<Props>): readonly LedgerRow[] {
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
export function AliquotLedger(props: Readonly<Props>): ReactNode {
  const rows = _getLedgerRows(props);
  return (
    <g>
      {rows.map((row, index) => {
        const y = 112 + index * 88;
        return (
          <g key={row.field}>
            <FitText
              text={props.input.copy[row.field]}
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
