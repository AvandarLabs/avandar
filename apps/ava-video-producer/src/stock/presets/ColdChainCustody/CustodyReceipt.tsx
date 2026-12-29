import { CustodyCount } from "./CustodyCount";
import { LastStopBracket } from "./LastStopBracket";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ColdChainCustody.schema";
import type { CustodyLayout } from "./getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = { input: Input; layout: CustodyLayout; opacity: number };

/** The last row of the legend, under all of its entries. */
const SUMMARY_ROW = 3;

/**
 * What is known once the last container has arrived: how many did, under the
 * last stop, and apart from that how many there are. Without the ledger only
 * the words for the arrival are left.
 */
export function CustodyReceipt({
  input,
  layout,
  opacity,
}: Readonly<Props>): ReactNode {
  const { copy, crates, showLedger } = input;
  const total = layout.getEntry({ column: 0, row: SUMMARY_ROW });
  const arrival = layout.getEntry({ column: 2, row: SUMMARY_ROW });
  return (
    <>
      {showLedger ? (
        <g data-ledger="custody" opacity={opacity}>
          <LastStopBracket place={layout.bracket} />
          <CustodyCount
            numCrates={crates.length}
            slotId="totals.total"
            x={total.markX}
            y={{ baseline: total.label.y }}
          />
          <SceneLabel
            {...total.label}
            text={copy.total}
            fit={{ slotId: "copy.total", fieldPath: ["copy", "total"] }}
          />
        </g>
      ) : undefined}
      <g data-physical-receipt={crates.length} opacity={opacity}>
        {showLedger ? (
          <CustodyCount
            numCrates={crates.length}
            slotId="totals.arrival"
            x={arrival.markX}
            y={{ baseline: arrival.label.y }}
          />
        ) : undefined}
        <SceneLabel
          {...arrival.label}
          text={copy.arrival}
          fit={{ slotId: "copy.arrival", fieldPath: ["copy", "arrival"] }}
        />
      </g>
    </>
  );
}
