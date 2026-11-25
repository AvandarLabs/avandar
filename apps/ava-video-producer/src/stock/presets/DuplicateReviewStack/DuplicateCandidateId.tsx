import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { translateRawDuplicateSlot } from "./DuplicateReviewTextGeometry";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  recordIndex: number;
  value: string;
  x: number;
  y: number;
  color: string;
};

/**
 * Renders the optional literal record ID tab for `DuplicateCandidateCopy`.
 */
export function DuplicateCandidateId({
  groupIndex,
  recordIndex,
  value,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const idSlot = translateRawDuplicateSlot(
    useStockRawTextSlot(`groups.${groupIndex}.records.${recordIndex}.id`),
    x,
    y,
  );
  return (
    <LiteralDataText
      slotContext={idSlot}
      value={value}
      x={x}
      y={y}
      color={color}
    />
  );
}
