import { OverlapCheckedRawText } from "../OverlapCheckedRawText";
import type { ReactNode } from "react";

type Props = { slotId: string; anchor?: "end" };

/** The axis value at one end, above the axis line. */
export function AxisEndLabel({ slotId, anchor }: Readonly<Props>): ReactNode {
  return (
    <OverlapCheckedRawText slotId={slotId} roleName="data" anchor={anchor} />
  );
}
