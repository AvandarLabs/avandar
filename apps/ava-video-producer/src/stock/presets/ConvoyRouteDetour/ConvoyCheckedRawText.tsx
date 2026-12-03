import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  fill?: string;
  children: ReactNode;
};

/**
 * Paints one checked `convoy-route-detour` raw single-line numeral while
 * preserving Classic `<text>` markup byte-for-byte.
 */
export function ConvoyCheckedRawText({
  slotId,
  fill,
  children,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  return (
    <GeospatialRawText slot={slot} fill={fill}>
      {children}
    </GeospatialRawText>
  );
}
