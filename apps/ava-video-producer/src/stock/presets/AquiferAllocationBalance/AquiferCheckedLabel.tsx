import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/** Paints one checked Aquifer Allocation Balance wrapped label from context. */
export function AquiferCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} />;
}
