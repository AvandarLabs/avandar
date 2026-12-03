import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import type { ReactNode } from "react";

type Props = {
  index: number;
  lineIndex: number;
  line: string;
  x: number;
};

/** Renders one checked literal identity chunk inside an observation tile. */
export function PickerObservationIdentityLine({
  index,
  lineIndex,
  line,
  x,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`observations.${index}.id.${lineIndex}`);
  return (
    <LiteralDataText
      slotContext={slot}
      value={line}
      x={x + 8}
      y={180 + lineIndex * 16}
    />
  );
}
