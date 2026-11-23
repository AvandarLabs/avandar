import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { getGeospatialTextSlot } from "./geospatialTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";
/** Draws normalized geospatial labels from their checked pure geometry. */
export function GeospatialLabels({
  slots,
  ids,
}: Readonly<{
  slots: readonly TextSlot[];
  ids: readonly string[];
}>): ReactNode {
  const selected = ids.map((id) => {
    const slot = getGeospatialTextSlot(slots, id);
    if (slot.policy === "single-line") {
      throw new Error(`Expected wrapped geospatial slot ${id}`);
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
