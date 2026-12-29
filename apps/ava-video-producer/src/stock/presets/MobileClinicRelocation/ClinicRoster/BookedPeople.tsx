import { Motion } from "../../../../motion";
import { RosterPerson } from "./RosterPerson";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { RosterLayout } from "../getClinicLayoutFromInput";
import type { ClinicScene } from "../getClinicSceneFromFrame";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  people: Input["people"];
  layout: RosterLayout;
  scene: Pick<ClinicScene, "rows" | "seated" | "bookings">;
  /** The size of the names of all people. */
  nameSize: FitTextSize;
  accent: string;
};

/**
 * Everyone with a slot. They wait among the slots, and once the clinic is
 * there each steps into the row of their own slot.
 */
export function BookedPeople({
  people,
  layout: { pitch, slotYs, bookings },
  scene: { rows, seated, bookings: shown },
  nameSize,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {bookings.map(({ person, slot, number, waiting }) => {
        return (
          <RosterPerson
            key={people[person].id}
            {...{ pitch, nameSize, accent, bookings: shown }}
            person={people[person]}
            index={person}
            slotNumber={number}
            column="people"
            y={Motion.mix({ t: seated, from: waiting.y, to: slotYs[slot] })}
            opacity={rows[waiting.row]}
          />
        );
      })}
    </>
  );
}
