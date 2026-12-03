import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `grievance-remedy-retest` label wrapped in its authored
 * SVG group so Classic markup remains byte-identical.
 */
export function GrievanceCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  return (
    <g>
      <StockCheckedLabel slotId={slotId} />
    </g>
  );
}
