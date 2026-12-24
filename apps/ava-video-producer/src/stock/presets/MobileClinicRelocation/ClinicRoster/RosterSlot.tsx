import { RosterName } from "./RosterName";
import { ROSTER_COLUMNS, SLOT_SIZE } from "./rosterPlaces.constants";
import { SlotBox } from "./SlotBox";
import { TakenSlot } from "./TakenSlot";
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
  accent: string;
};

const { markX, nameX } = ROSTER_COLUMNS.slots;
/** Any name of a slot fits on two lines of this width. */
const NAME_WIDTH = 181;
const NAME_SIZE = 14;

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
  accent,
}: Readonly<Props>): ReactNode {
  const place = { x: markX, y };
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
        {...{ y, pitch }}
        text={label}
        x={nameX}
        width={NAME_WIDTH}
        fontSize={NAME_SIZE}
        fit={{
          slotId: `slots.${index}.label`,
          fieldPath: ["slots", index, "label"],
        }}
      />
    </g>
  );
}
