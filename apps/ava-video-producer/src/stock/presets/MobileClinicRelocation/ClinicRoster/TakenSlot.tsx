import { NumberTag } from "./NumberTag";
import { SLOT_SIZE } from "./rosterPlaces.constants";
import { SlotBox } from "./SlotBox";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  index: number;
  /** The middle of the slot. */
  x: number;
  y: number;
  opacity: number;
  accent: string;
};

/** What a slot gets once someone has it: a stronger box and its number. */
export function TakenSlot({
  slotId,
  index,
  x,
  y,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g opacity={opacity}>
      <SlotBox {...{ x, y, accent }} size={SLOT_SIZE} />
      <g data-slot-tag={slotId}>
        <NumberTag
          {...{ x, y, accent }}
          number={index + 1}
          fit={{
            slotId: `slots.${index}.tag`,
            fieldPath: ["slots", index],
          }}
        />
      </g>
    </g>
  );
}
