import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { getRegistrationLabelTuples } from "./getCoordinateFrameRegistrationTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { slots: readonly TextSlot[] };

/** Preserves LabelSlots markup while drawing the pure checked geometry. */
export function RegistrationLabels({ slots }: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      labels={getRegistrationLabelTuples(slots)}
      slotContexts={slots.map((slot) => {
        if (slot.policy === "single-line") {
          throw new Error(`Expected wrapped registration slot ${slot.slotId}`);
        }
        return { ...slot, checked: true };
      })}
    />
  );
}
