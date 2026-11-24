import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import type { ReactNode } from "react";

/** Inputs used by ObservedValue for its parent scene. */
type Props = { value: string; index: number };

/** Renders the exact checked observed value for StationSheets. */
export function ObservedValue({ value, index }: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`tests.${index}.observed`);
  return (
    <LiteralDataText value={value} x={slot.x} y={slot.y} slotContext={slot} />
  );
}
