import { FitText } from "../../primitives/FitText/FitText";
import { OutreachLedgerValue } from "./OutreachLedgerValue";
import type { ReactNode } from "react";

/** Authored ledger column and its attainable values. */
export type LedgerRow = {
  key: string;
  label: string;
  value: number;
  envelopeTexts: readonly string[];
  visible: boolean;
  color: string;
};

/** Both literal values and labels retain their fixed ledger columns. */
export function OutreachLedgerRows({
  rows,
}: Readonly<{ rows: readonly LedgerRow[] }>): ReactNode {
  return (
    <g>
      {rows.map((row, index) => {
        return row.visible ? (
          <g key={index}>
            <OutreachLedgerValue
              field={row.key}
              text={String(row.value)}
              envelopeTexts={row.envelopeTexts}
              x={45 + index * 150}
              color={row.color}
            />
            <FitText
              fit={{ slotId: `copy.${row.key}`, fieldPath: ["copy", row.key] }}
              text={row.label}
              x={45 + index * 150}
              y={478}
              width={135}
              fontSize={12}
              maxLines={7}
              color={row.color}
              breakLongWords
              normalizeWhitespace
            />
          </g>
        ) : undefined;
      })}
    </g>
  );
}
