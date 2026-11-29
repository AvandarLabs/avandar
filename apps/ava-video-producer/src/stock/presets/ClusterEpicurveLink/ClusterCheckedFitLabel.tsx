import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `cluster-epicurve-link` wrapped label from preflight
 * geometry while keeping Classic SVG markup exact.
 */
export function ClusterCheckedFitLabel({ slotId }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} />;
}
