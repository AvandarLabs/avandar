import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  line: string;
  x: number;
  y: number;
};

/** Renders one checked literal line inside a cached relation table cell. */
export function CacheCellLine({
  slotId,
  line,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  return <LiteralDataText slotContext={slot} value={line} x={x} y={y} />;
}
