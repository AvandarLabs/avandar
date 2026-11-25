import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import type { ReactNode } from "react";

type Props = {
  entityIndex: number;
  entityId: string;
  y: number;
};

/**
 * Renders the foreground entity group key label for
 * `SpineObservationContribution`.
 */
export function SpineGroupEntityId({
  entityIndex,
  entityId,
  y,
}: Readonly<Props>): ReactNode {
  const entityIdSlot = useStockRawTextSlot(`groups.${entityIndex}.entityId`);
  return (
    <LiteralDataText
      slotContext={entityIdSlot}
      value={entityId}
      x={235}
      y={y}
    />
  );
}
