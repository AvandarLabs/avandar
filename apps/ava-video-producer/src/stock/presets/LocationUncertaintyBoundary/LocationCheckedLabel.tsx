import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `location-uncertainty-boundary` label via `FitText` so
 * grouped `<LabelSlots>` Classic SVG markup stays byte-identical.
 */
export function LocationCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} />;
}
