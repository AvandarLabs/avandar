import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { BOXES } from "../gridPlaces.constants";
import { WaitingSign } from "../WaitingSign";
import { READOUT_LINE, useReadoutPlaces } from "./useReadoutPlaces";
import type { ReactNode } from "react";

type Props = { numAssigned: number | undefined; numPoints: number };

/** From the baseline up to the middle of the waiting sign. */
const SIGN_RISE = 5;

/**
 * How many of the supplied points have landed so far. The words around the
 * figure stand still while it counts up.
 */
export function AssignedReadout({
  numAssigned,
  numPoints,
}: Readonly<Props>): ReactNode {
  const { supplied, fontSize, y, middle, suppliedX } =
    useReadoutPlaces(numPoints);
  const line = { ...READOUT_LINE, fontSize, y };
  const fieldPath = ["points"];
  return (
    <g>
      <LabelInRoom
        {...{ ...line, text: "Assigned", x: BOXES.x }}
        fit={{ slotId: "assigned.name", fieldPath }}
      />
      {numAssigned === undefined ? (
        <WaitingSign name="sum" x={middle} y={y - SIGN_RISE} />
      ) : (
        <LabelInRoom
          {...{ ...line, text: String(numAssigned), x: middle }}
          anchor="middle"
          fit={{ slotId: "assigned.count", fieldPath }}
        />
      )}
      <LabelInRoom
        {...{ ...line, text: supplied, x: suppliedX }}
        fit={{ slotId: "assigned.supplied", fieldPath }}
      />
    </g>
  );
}
