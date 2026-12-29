import { PushdownLabel } from "../PushdownLabel";
import { getCountText } from "./getCountText/getCountText";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { PushdownLayout } from "../usePushdownLayout";
import type { ReactNode } from "react";

type Props = {
  kind: "source" | "excluded" | "transferred";
  /** What is counted. */
  name: Pick<TextFitHint, "fieldPath"> & { text: string };
  value: number;
  column: { x: number; width: number };
  input: Input;
  layout: PushdownLayout;
  /** The size of the values, which no count is larger than. */
  fontSize: number;
};

/** One count under the rows it counts. Without totals only its name stays. */
export function PushdownCount({
  kind,
  name,
  value,
  column,
  input: { metric, showTotals },
  layout: { countNames, counts },
  fontSize,
}: Readonly<Props>): ReactNode {
  const label = { ...column, step: "md", most: fontSize } as const;
  return (
    <g data-accounting={kind}>
      <PushdownLabel
        {...{ ...label, ...countNames, text: name.text }}
        fit={{ slotId: `ledger.${kind}.label`, fieldPath: name.fieldPath }}
      />
      {showTotals ? (
        <PushdownLabel
          {...{ ...label, ...counts }}
          text={getCountText({ value, unit: metric.rowUnit })}
          fit={{
            slotId: `ledger.${kind}.total`,
            fieldPath: ["metric", "rowUnit"],
          }}
        />
      ) : undefined}
    </g>
  );
}
