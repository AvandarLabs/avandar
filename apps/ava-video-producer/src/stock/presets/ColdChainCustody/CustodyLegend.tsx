import { CustodyLegendEntry, type LegendEntry } from "./CustodyLegendEntry";
import { CustodyReceipt } from "./CustodyReceipt";
import type { Input } from "./ColdChainCustody.schema";
import type { CustodyLayout } from "./getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: CustodyLayout;
  /** How far the marks and their words have come in. */
  opacity: number;
  /** How far the counts have come in. Undefined before they are known. */
  receipt: number | undefined;
  accent: string;
};

/** Every mark's meaning. One column for each kind of fact. */
const COLUMNS: ReadonlyArray<readonly LegendEntry[]> = [
  [
    { captionKey: "logged", fact: { kind: "monitoring", value: "logged" } },
    { captionKey: "review", fact: { kind: "monitoring", value: "review" } },
    { captionKey: "missing", fact: { kind: "monitoring", value: "missing" } },
  ],
  [
    {
      captionKey: "acknowledged",
      fact: { kind: "acknowledgement", value: true },
    },
    {
      captionKey: "receiptMissing",
      fact: { kind: "acknowledgement", value: false },
    },
  ],
  [
    { captionKey: "sealIntact", fact: { kind: "seal", value: "intact" } },
    { captionKey: "sealBroken", fact: { kind: "seal", value: "broken" } },
    { captionKey: "sealUnknown", fact: { kind: "seal", value: "unknown" } },
  ],
];

/**
 * What the marks mean and, once every container has arrived, how often each
 * was recorded at the last stop. The three kinds of fact are counted apart.
 */
export function CustodyLegend({
  input,
  layout,
  opacity,
  receipt,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g opacity={opacity}>
      {COLUMNS.map((entries, column) => {
        return column === 0 && !input.showMonitoring ? undefined : (
          <g key={entries[0].captionKey} data-legend-column={column}>
            {entries.map((entry, row) => {
              return (
                <CustodyLegendEntry
                  key={entry.captionKey}
                  {...entry}
                  {...{ input, receipt, accent }}
                  place={layout.getEntry({ column, row })}
                  cell={`${column}-${row}`}
                />
              );
            })}
          </g>
        );
      })}
      {receipt === undefined ? undefined : (
        <CustodyReceipt {...{ input, layout }} opacity={receipt} />
      )}
    </g>
  );
}
