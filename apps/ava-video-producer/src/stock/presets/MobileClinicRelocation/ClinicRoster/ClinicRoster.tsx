import { propEq } from "@avandar/utils";
import { PairHighlights } from "./PairHighlights";
import { RosterPeople } from "./RosterPeople";
import { RosterRule } from "./RosterRule";
import { RosterSlot } from "./RosterSlot";
import type { RosterLayout } from "../getClinicLayoutFromInput";
import type { ClinicScene } from "../getClinicSceneFromFrame";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  slots: Input["slots"];
  people: Input["people"];
  layout: RosterLayout;
  scene: Pick<ClinicScene, "rows" | "bookings" | "highlights">;
  accent: string;
};

/** The line under the clinic's name. */
const HEADER_RULE_Y = 142;

/**
 * Who has which slot, which slots are free and who has none. Each slot has a
 * row, and whoever has it stands in that row with the same number.
 */
export function ClinicRoster({
  slots,
  people,
  layout,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <PairHighlights {...{ layout, accent }} highlights={scene.highlights} />
      {scene.bookings === undefined ? undefined : (
        <g data-roster-rule="header">
          <RosterRule
            y={HEADER_RULE_Y}
            line="headerRule"
            color={accent}
            drawn={scene.bookings}
          />
        </g>
      )}
      {slots.map((slot, index) => {
        return (
          <RosterSlot
            key={slot.id}
            {...{ slot, index, accent }}
            y={layout.slotYs[index]}
            pitch={layout.pitch}
            isTaken={layout.bookings.some(propEq("slot", index))}
            opacity={scene.rows[index]}
            bookings={scene.bookings}
          />
        );
      })}
      <RosterPeople {...{ people, layout, scene, accent }} />
    </g>
  );
}
