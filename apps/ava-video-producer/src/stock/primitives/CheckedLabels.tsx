import { getFitTextSizeFromSlot } from "./FitText/getFitTextSizeFromSlot";
import { LabelSlots } from "./LabelSlots/LabelSlots";
import { getStockTextSlot } from "./stockTextSlots";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slots: readonly TextSlot[];
  ids: readonly string[];
};

/** Draws normalized stock labels from their checked pure geometry. */
export function CheckedLabels({ slots, ids }: Readonly<Props>): ReactNode {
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
          getFitTextSizeFromSlot(slot),
          slot.maxLines,
        ];
      })}
      slotContexts={selected.map((slot) => {
        return { ...slot, checked: true };
      })}
    />
  );
}
