import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  color?: string;
};

/** Fixed readable labels preserve original authored copy in aria. */
export function SceneLabel({ slotId, color }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} color={color} />;
}
