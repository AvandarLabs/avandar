import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { AQUIFER_CUES } from "../aquiferCues.constants";
import { AquiferOwnershipKey } from "../AquiferOwnershipKey";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  /** The upper end of the approved share. */
  knobY: number;
  refused: number;
};

const { x, top, width } = AQUIFER_PLACES.column;
/** The key stands this far to the left of the refused part. */
const KEY_X = x - 18;
const KEY_ROOM = 11;

/** The part of the column over the knob, which stays empty. */
export function RefusedShare({
  frame,
  knobY,
  refused,
}: Readonly<Props>): ReactNode {
  const stroke = useHolderLine();
  const strokeWidth = useCappedStroke("hairline");
  return frame < AQUIFER_CUES.decided ? undefined : (
    <>
      <SteadyRect
        data-unallocated="true"
        data-quantity={refused}
        {...{ x, width }}
        y={top}
        height={refused > 0 ? knobY - top : 0}
        fill="none"
        {...{ stroke, strokeWidth }}
      />
      <g data-flow-ownership="unallocated">
        <AquiferOwnershipKey
          number={4}
          x={KEY_X}
          y={Math.max(top + KEY_ROOM, (top + knobY) / 2)}
          slotId="flowKeys.unallocated"
          fieldPath={["flows", "requestedWithdrawalM3"]}
        />
      </g>
    </>
  );
}
