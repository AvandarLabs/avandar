import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { translateSchemaEvolutionSlot } from "./SchemaEvolutionTextGeometry";
import type { ReactNode } from "react";

type Props = {
  id: string;
  slotId: string;
  value: string;
  x: number;
  y: number;
  opacity: number;
  isMissing: boolean;
};
/** Missing evidence remains explicit in the added field. */
export function EvolutionAddedValue({
  id,
  slotId,
  value,
  x,
  y,
  opacity,
  isMissing,
}: Readonly<Props>): ReactNode {
  const addedSlot = translateSchemaEvolutionSlot(
    useStockWrappedTextSlot(slotId),
    x + 535,
    y + 15,
  );
  return (
    <g opacity={opacity} data-missing-value={isMissing ? id : undefined}>
      <LabelSlots
        labels={[[value, x + 535, y + 15, 230, 12, 3]]}
        slotContexts={[addedSlot]}
      />
    </g>
  );
}
