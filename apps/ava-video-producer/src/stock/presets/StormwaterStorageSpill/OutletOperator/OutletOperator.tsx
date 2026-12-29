import { getSidedX } from "../stormwaterPlaces.constants";
import { OperatorAtWheel } from "./OperatorAtWheel";
import { OperatorLabel } from "./OperatorLabel";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof OperatorLabel> &
  ComponentProps<typeof OperatorAtWheel>;

/**
 * The operator on the bank away from the spill, whose hand stays on the
 * wheel's handle and turns it. The other hand carries the toolbox.
 */
export function OutletOperator({
  input,
  type,
  ...figure
}: Readonly<Props>): ReactNode {
  const width = getSidedX({ x: 0, side: "left" });
  const isMirrored = input.overflowSide === "left";
  return (
    <>
      <g
        transform={isMirrored ? `translate(${width} 0) scale(-1 1)` : undefined}
      >
        <OperatorAtWheel {...figure} />
      </g>
      <OperatorLabel {...{ input, type }} />
    </>
  );
}
