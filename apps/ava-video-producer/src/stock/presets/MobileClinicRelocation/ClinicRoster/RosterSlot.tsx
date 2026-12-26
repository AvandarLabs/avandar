import { getSlotNamePlace } from "./namePlaceHelpers";
import { RosterName } from "./RosterName";
import { ROSTER_COLUMNS, SLOT_SIZE } from "./rosterPlaces.constants";
import { SlotBox } from "./SlotBox";
import { TakenSlot } from "./TakenSlot";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  slot: Input["slots"][number];
  index: number;
  y: number;
  pitch: number;
  isTaken: boolean;
  /** How far the row has come in. */
  opacity: number;
  /** How far the bookings have come in. Undefined before they are known. */
  bookings: number | undefined;
  /** The size of the names of all slots. */
  nameSize: FitTextSize;
  accent: string;
};

/**
 * One slot in a row of its own. A slot that someone has gets its number as
 * soon as the clinic is there. A free one stays an empty box.
 */
export function RosterSlot({
  slot: { id, label },
  index,
  y,
  pitch,
  isTaken,
  opacity,
  bookings,
  nameSize,
  accent,
}: Readonly<Props>): ReactNode {
  const place = { x: ROSTER_COLUMNS.slots.markX, y };
  return (
    <g opacity={opacity}>
      <g data-slot-id={id} data-occupied={isTaken}>
        <SlotBox {...place} size={SLOT_SIZE} />
        {isTaken && bookings !== undefined ? (
          <TakenSlot
            {...{ ...place, index, accent }}
            slotId={id}
            opacity={bookings}
          />
        ) : undefined}
      </g>
      <RosterName
        place={getSlotNamePlace({ index, label, y, pitch })}
        fontSize={nameSize}
      />
    </g>
  );
}
