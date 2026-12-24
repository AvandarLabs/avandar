import { propEq } from "@avandar/utils";
import { BookedPeople } from "./BookedPeople";
import { PairHighlights } from "./PairHighlights";
import { RosterRule } from "./RosterRule";
import { RosterSlot } from "./RosterSlot";
import { UnbookedPeople } from "./UnbookedPeople";
import { useRosterNameSizes } from "./useRosterNameSizes";
import type { RosterLayout } from "../getClinicLayoutFromInput";
import type { ClinicScene } from "../getClinicSceneFromFrame";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  slots: Input["slots"];
  people: Input["people"];
  layout: RosterLayout;
  scene: Pick<ClinicScene, "rows" | "seated" | "bookings" | "highlights">;
  accent: string;
};

/** The line under the clinic's name. */
const HEADER_RULE_Y = 142;

/**
 * Who has which slot, which slots are free and who has none. Each slot has a
 * row, and whoever has it ends up in that row with the same number.
 */
export function ClinicRoster({
  slots,
  people,
  layout,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { bookings } = scene;
  const nameSizes = useRosterNameSizes({ slots, people, layout });
  const shared = { people, layout, scene, accent, nameSize: nameSizes.people };
  return (
    <g>
      <PairHighlights {...{ layout, accent }} highlights={scene.highlights} />
      {bookings === undefined ? undefined : (
        <g data-roster-rule="header">
          <RosterRule
            y={HEADER_RULE_Y}
            line="headerRule"
            color={accent}
            drawn={bookings}
          />
        </g>
      )}
      {slots.map((slot, index) => {
        return (
          <RosterSlot
            key={slot.id}
            {...{ slot, index, bookings, accent }}
            y={layout.slotYs[index]}
            pitch={layout.pitch}
            isTaken={layout.bookings.some(propEq("slot", index))}
            opacity={scene.rows[index]}
            nameSize={nameSizes.slots}
          />
        );
      })}
      <BookedPeople {...shared} />
      <UnbookedPeople {...shared} />
    </g>
  );
}
