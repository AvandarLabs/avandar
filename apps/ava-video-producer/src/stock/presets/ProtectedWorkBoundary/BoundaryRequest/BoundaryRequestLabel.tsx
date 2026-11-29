import { BoundaryCheckedSlot } from "../BoundaryCheckedSlot";
import type { useBoundaryRequestPresentation } from "./useBoundaryRequestPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useBoundaryRequestPresentation>,
  "position"
>;
/** Render the boundary request label. */
export function BoundaryRequestLabel({ position }: Readonly<Props>): ReactNode {
  return (
    <BoundaryCheckedSlot
      slotId="request.label"
      x={position.x + 7}
      y={position.y + 20}
    />
  );
}
