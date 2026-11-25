import { PushdownCountLabelOnly } from "./PushdownCountLabelOnly";
import { PushdownCountWithTotal } from "./PushdownCountWithTotal";
import type { Input } from "./PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  kind: "source" | "excluded" | "transferred";
  label: string;
  value: number;
  x: number;
  width: number;
  input: Input;
};
/**
 * One explicit denominator keeps its complete supplied caption and row unit.
 */
export function PushdownCount({
  kind,
  label,
  value,
  x,
  width,
  input,
}: Readonly<Props>): ReactNode {
  return (
    <g data-accounting={kind}>
      {input.showTotals ? (
        <PushdownCountWithTotal
          kind={kind}
          label={label}
          value={value}
          rowUnit={input.metric.rowUnit}
          x={x}
          width={width}
        />
      ) : (
        <PushdownCountLabelOnly kind={kind} label={label} x={x} width={width} />
      )}
    </g>
  );
}
