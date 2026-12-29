import { ROSTER_COLUMNS } from "./rosterPlaces.constants";
import type { RosterColumn } from "../getClinicLayoutFromInput";
import type { RosterNamePlace } from "./rosterNameRoomHelpers";

type Options = {
  /** The name's position in the input. */
  index: number;
  label: string;
  y: number;
  pitch: number;
};

/** Any name fits on two lines of this width, at its usual size. */
const WIDTHS = { slot: 181, person: 187 };

/** Where the name of a slot stands. */
export function getSlotNamePlace({
  index,
  label: text,
  ...row
}: Readonly<Options>): RosterNamePlace {
  return {
    ...{ ...row, text },
    x: ROSTER_COLUMNS.slots.nameX,
    width: WIDTHS.slot,
    fit: {
      slotId: `slots.${index}.label`,
      fieldPath: ["slots", index, "label"],
    },
  };
}

/** Where the name of a person stands. */
export function getPersonNamePlace({
  index,
  label: text,
  column,
  ...row
}: Readonly<Options & { column: RosterColumn }>): RosterNamePlace {
  return {
    ...{ ...row, text },
    x: ROSTER_COLUMNS[column].nameX,
    width: WIDTHS.person,
    fit: {
      slotId: `people.${index}.label`,
      fieldPath: ["people", index, "label"],
    },
  };
}
