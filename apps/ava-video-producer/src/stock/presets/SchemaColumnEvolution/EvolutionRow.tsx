import { useContext } from "react";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { EvolutionAddedValue } from "./EvolutionAddedValue";
import { EvolutionRowBackdrop } from "./EvolutionRowBackdrop";
import { translateSchemaEvolutionSlot } from "./SchemaEvolutionTextGeometry";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = {
  record: Input["earlierRecords"][number] & { addedValue?: string | null };
  slotPrefix: string;
  x: number;
  y: number;
  accent: string;
  expansion: number;
  missingLabel: string;
  missingOpacity: number;
  isLater?: boolean;
};

function _getRowSlotContexts(
  slots: readonly TextSlot[] | undefined,
  slotPrefix: string,
  x: number,
  y: number,
): CheckedWrappedTextSlotContext[] {
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const specs = [
    [`${slotPrefix}.label`, x + 14, y + 16],
    [`${slotPrefix}.id`, x + 14, y + 52],
    [`${slotPrefix}.recordedValue`, x + 310, y + 15],
  ] as const;
  return specs.map(([slotId, slotX, slotY]) => {
    const slot = getStockTextSlot(slots, slotId);
    if (slot.policy === "single-line") {
      throw new Error(`Expected wrapped stock slot ${slotId}`);
    }
    return translateSchemaEvolutionSlot(
      { ...slot, checked: true },
      slotX,
      slotY,
    );
  });
}

/** Retained identity, original value and explicit absent collection value. */
export function EvolutionRow({
  record,
  slotPrefix,
  x,
  y,
  accent,
  expansion,
  missingLabel,
  missingOpacity,
  isLater = false,
}: Readonly<Props>): ReactNode {
  const isMissing = !isLater || record.addedValue === null;
  const slots = useContext(StockTextSlotsContext);
  const rowSlots = _getRowSlotContexts(slots, slotPrefix, x, y);
  return (
    <g
      data-earlier-record={isLater ? undefined : record.id}
      data-later-record={isLater ? record.id : undefined}
    >
      <EvolutionRowBackdrop
        id={record.id}
        {...{ x, y, accent, expansion, isLater }}
      />
      <LabelSlots
        labels={[
          [record.label, x + 14, y + 16, 294, 12, 2],
          [record.id, x + 14, y + 52, 280, 12, 1],
          [record.recordedValue, x + 310, y + 15, 195, 12, 3],
        ]}
        slotContexts={rowSlots}
      />
      <EvolutionAddedValue
        id={record.id}
        slotId={`${slotPrefix}.addedValue`}
        value={isMissing ? missingLabel : (record.addedValue ?? missingLabel)}
        {...{ x, y, isMissing }}
        opacity={missingOpacity}
      />
    </g>
  );
}
