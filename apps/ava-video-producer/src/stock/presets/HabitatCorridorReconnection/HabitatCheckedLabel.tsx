import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `habitat-corridor-reconnection` label directly via
 * `FitText` so Classic SVG markup stays byte-identical.
 */
export function HabitatCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} />;
}
