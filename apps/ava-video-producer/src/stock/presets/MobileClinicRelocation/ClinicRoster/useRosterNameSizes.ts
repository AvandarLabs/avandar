import { useClinicTextSize } from "../ClinicText/useClinicTextSize";
import { getPersonNamePlace, getSlotNamePlace } from "./namePlaceHelpers";
import { getRosterNameRoom } from "./rosterNameRoomHelpers";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { RosterLayout } from "../getClinicLayoutFromInput";
import type { Input } from "../MobileClinicRelocation.schema";

/** The size that the names of all slots have, and the one of all people. */
export type RosterNameSizes = { slots: FitTextSize; people: FitTextSize };

/**
 * The type sizes of the roster. Every row is as high as the next, so any of
 * them tells how much room a name has.
 */
export function useRosterNameSizes({
  slots,
  people,
  layout: { pitch, slotYs },
}: Readonly<{
  slots: Input["slots"];
  people: Input["people"];
  layout: RosterLayout;
}>): RosterNameSizes {
  const row = { y: slotYs[0], pitch };
  return {
    slots: useClinicTextSize({
      usualSize: 14,
      getRooms: (fontSize) => {
        return slots.map(({ label }, index) => {
          const place = getSlotNamePlace({ ...row, index, label });
          return getRosterNameRoom({ ...place, fontSize });
        });
      },
    }),
    people: useClinicTextSize({
      usualSize: 12,
      getRooms: (fontSize) => {
        return people.map(({ label }, index) => {
          const name = { ...row, index, label, column: "people" } as const;
          return getRosterNameRoom({ ...getPersonNamePlace(name), fontSize });
        });
      },
    }),
  };
}
