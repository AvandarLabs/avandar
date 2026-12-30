import { PushdownCopy } from "./PushdownCopy";
import { PushdownSourceRow } from "./PushdownSourceRow";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { PushdownOutcome } from "../pushdownOutcomeHelpers";
import type { PushdownLayout } from "../usePushdownLayout";
import type { PushdownRowType } from "./usePushdownRowType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  layout: PushdownLayout;
  outcome: PushdownOutcome;
  type: PushdownRowType;
};

/** All originals, and under them the copies of those that fit. */
export function PushdownRows({
  input,
  frame,
  accent,
  layout: { rowsTop, pitch },
  outcome: { matches },
  type,
}: Readonly<Props>): ReactNode {
  const copyTop = rowsTop + (type.height - type.copy.height) / 2;
  return (
    <>
      {matches.map((match, index) => {
        return (
          <PushdownCopy
            key={match.row.id}
            {...{ match, frame, accent, type }}
            fromTop={copyTop + match.rowIndex * pitch}
            toTop={copyTop + index * pitch}
          />
        );
      })}
      {input.rows.map((row, rowIndex) => {
        return (
          <PushdownSourceRow
            key={row.id}
            {...{ input, rowIndex, frame, accent, type }}
            top={rowsTop + rowIndex * pitch}
          />
        );
      })}
    </>
  );
}
