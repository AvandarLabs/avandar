import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
  fill?: string;
  children: ReactNode;
};

/**
 * Paints one checked `recipient-confirmed-handover` single-line raw text slot
 * while preserving Classic `<text>` markup byte-for-byte and keeping frame
 * envelopes intact for live receipt counts.
 */
export function HandoverCheckedRawText({
  slotId,
  text,
  fill,
  children,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const activeSlot = text === undefined ? slot : { ...slot, text };
  return (
    <GeospatialRawText slot={activeSlot} fill={fill}>
      {children}
    </GeospatialRawText>
  );
}
