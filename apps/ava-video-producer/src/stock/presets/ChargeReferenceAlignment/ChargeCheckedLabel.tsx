import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/** Paints one checked `charge-reference-alignment` label via `FitText`. */
export function ChargeCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} />;
}
