import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  color?: string;
};

/**
 * Paints one checked `shared-foundation` label directly through `FitText`
 * without adding wrapper markup.
 */
export function FoundationCheckedLabel({
  slotId,
  color,
}: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} color={color} />;
}
