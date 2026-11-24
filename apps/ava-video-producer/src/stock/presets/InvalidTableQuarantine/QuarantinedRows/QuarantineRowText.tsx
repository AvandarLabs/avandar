import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { QuarantineGeometry } from "../QuarantineGeometry";
import type { ReactNode } from "react";

/** Inputs used by QuarantineRowText for its parent scene. */
type Props = { value: string; x: number; index: number; slotId: string };

/** Renders each exact checked row value for QuarantinedRows. */
export function QuarantineRowText({
  value,
  x,
  index,
  slotId,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const row = QuarantineGeometry.row(index, x);
  const delta = x - QuarantineGeometry.tableX;
  const context = {
    ...slot,
    x: row.textX,
    availableBounds: slot.availableBounds
      ? { ...slot.availableBounds, x: slot.availableBounds.x + delta }
      : undefined,
  };
  return (
    <LiteralDataText
      value={value}
      x={row.textX}
      y={row.textY}
      slotContext={context}
    />
  );
}
