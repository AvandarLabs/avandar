import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Renders one checked `carbon-storage-accounting` label using its preflight
 * wrapped slot context while keeping Classic SVG markup identical.
 */
export function CarbonCheckedFitText({ slotId }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} />;
}
