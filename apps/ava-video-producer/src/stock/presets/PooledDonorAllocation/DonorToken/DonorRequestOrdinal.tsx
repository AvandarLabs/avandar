import { AllocationCheckedRawText } from "../AllocationCheckedRawText";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  fill: string;
};
/** Render the checked donor request ordinal. */
export function DonorRequestOrdinal({
  slotId,
  fill,
}: Readonly<Props>): ReactNode {
  return <AllocationCheckedRawText slotId={slotId} fill={fill} />;
}
