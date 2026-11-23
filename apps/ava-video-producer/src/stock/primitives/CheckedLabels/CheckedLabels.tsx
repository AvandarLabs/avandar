import { LabelSlots } from "../LabelSlots/LabelSlots";
import { getStockTextSlot } from "../stockTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../FitText/wrapTextToLines";
import type { ReactNode } from "react";
/** Draws normalized stock labels from their checked pure geometry. */
export function CheckedLabels({
  slots,
  ids,
}: Readonly<{
  slots: readonly TextSlot[];
  ids: readonly string[];
}>): ReactNode {
  const selected = ids.map((id) => {
    const slot = getStockTextSlot(slots, id);
    if (slot.policy === "single-line") {
      throw new Error(`Expected wrapped stock slot ${id}`);
    }
    return slot;
  });
  return (
    <LabelSlots
      labels={selected.map((slot) => {
        return [
          slot.text,
          slot.x,
          slot.y,
          slot.width,
          slot.fontSize as FitTextSize,
          slot.maxLines,
        ];
      })}
      slotContexts={selected.map((slot) => {
        return { ...slot, checked: true };
      })}
    />
  );
}
