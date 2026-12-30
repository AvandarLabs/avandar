import { makeDetailSimplificationFromInput } from "../makeDetailSimplificationFromInput";
import { DetailTestRow } from "./DetailTestRow";
import { LedgerCount } from "./LedgerCount";
import { LedgerCountLabels } from "./LedgerCountLabels";
import { LedgerTolerance } from "./LedgerTolerance";
import type { Input } from "../GeometryDetailBudget.schema";
import type { DetailState } from "../getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  state: DetailState;
};

/**
 * How many points are known to stay and to go, what the tolerance allows, and
 * every test so far with its verdict.
 */
export function DetailLedger({
  input,
  frame,
  accent,
  state: { tests, numVerdicts, vertexStates },
}: Readonly<Props>): ReactNode {
  const [keptCount, removedCount] = (["kept", "removed"] as const).map(
    (wanted) => {
      return vertexStates.filter((state) => {
        return state === wanted;
      }).length;
    },
  );
  const { keptIndices, removed } = makeDetailSimplificationFromInput(input);
  return (
    <g>
      <LedgerCountLabels labels={input.labels} accent={accent} />
      <LedgerCount
        data-kept-count={keptCount}
        kind="kept"
        y={210}
        count={keptCount}
        total={keptIndices.length}
      />
      <LedgerCount
        data-removed-count={removedCount}
        kind="removed"
        y={274}
        count={removedCount}
        total={removed.length}
      />
      <LedgerTolerance tolerance={input.tolerance} unit={input.labels.unit} />
      {tests.map((test, index) => {
        return (
          <DetailTestRow
            key={`${test.start}:${test.end}`}
            {...{ test, index, frame, accent }}
            tolerance={input.tolerance}
            isDecided={index < numVerdicts}
          />
        );
      })}
    </g>
  );
}
