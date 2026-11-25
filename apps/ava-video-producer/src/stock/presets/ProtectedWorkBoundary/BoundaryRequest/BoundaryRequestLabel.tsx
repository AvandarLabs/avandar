import { BoundaryCheckedSlot } from "../BoundaryCheckedSlot";
import type { useBoundaryRequestPresentation } from "./useBoundaryRequestPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useBoundaryRequestPresentation>,
  "position"
>;
/** Render the boundary request label. */
export function BoundaryRequestLabel(props: Readonly<Props>): ReactNode {
  return (
    <BoundaryCheckedSlot
      slotId="request.label"
      x={props.position.x + 7}
      y={props.position.y + 20}
    />
  );
}
