import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  color?: string;
};

/** Paints one checked `environmental-observation-gaps` label via `FitText`. */
export function ObservationCheckedLabel({
  slotId,
  color,
}: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} color={color} />;
}
