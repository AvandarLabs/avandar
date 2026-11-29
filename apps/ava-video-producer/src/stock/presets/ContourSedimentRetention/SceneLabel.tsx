import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  color?: string;
};

/** Paints one checked `contour-sediment-retention` label through `FitText`. */
export function SceneLabel({ slotId, color }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} color={color} />;
}
