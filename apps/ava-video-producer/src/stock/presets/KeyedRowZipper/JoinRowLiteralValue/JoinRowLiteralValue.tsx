import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { translateRawJoinSlot } from "../KeyedRowZipperTextGeometry";
import type { getJoinRowLayoutFromInputAndFrame } from "../getJoinRowLayoutFromInputAndFrame";
import type { Input } from "../KeyedRowZipper.schema";
import type { ReactNode } from "react";

type Props = {
  row: Input["leftRows"][number];
  side: "left" | "right";
  index: number;
  x: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>["x"];
  y: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>["y"];
  isContext: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>["isContext"];
};

/** Renders the outline row with checked authored literal geometry. */
export function JoinRowLiteralValue({
  row,
  side,
  index,
  x,
  y,
  isContext,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`${side}Rows.${index}.value`);
  const targetY = y + (isContext ? 33 : 43);
  const translated = translateRawJoinSlot(slot, x + 12, targetY);
  return (
    <LiteralDataText
      slotContext={translated}
      value={row.value}
      x={x + 12}
      y={targetY}
    />
  );
}
