import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/** Paints one checked `aid-cargo-mode-handoff` wrapped label from context. */
export function AidCargoCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} />;
}
