import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RosterPerson } from "./RosterPerson";
import { RosterRule } from "./RosterRule";
import type { RosterLayout } from "../getClinicLayoutFromInput";
import type { ClinicScene } from "../getClinicSceneFromFrame";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  people: Input["people"];
  layout: RosterLayout;
  scene: Pick<ClinicScene, "rows" | "bookings">;
  accent: string;
};

/**
 * Everyone in the roster: people with a slot beside it, and people without
 * one under a line of their own.
 */
export function RosterPeople({
  people,
  layout: { pitch, slotYs, bookings, unbooked, dividerY },
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { line } = GraphicThemeHooks.useGraphicTokens().color;
  const shared = { pitch, accent, bookings: scene.bookings };
  return (
    <>
      {bookings.map(({ person, slot, number }) => {
        return (
          <RosterPerson
            key={people[person].id}
            {...shared}
            person={people[person]}
            index={person}
            slotNumber={number}
            column="people"
            y={slotYs[slot]}
            opacity={scene.rows[slot]}
          />
        );
      })}
      {unbooked.length > 0 ? (
        <g data-unbooked-rule="group" opacity={scene.rows[unbooked[0].row]}>
          <RosterRule y={dividerY} line="divider" color={line} />
        </g>
      ) : undefined}
      {unbooked.map(({ person, row, column, y }) => {
        return (
          <RosterPerson
            key={people[person].id}
            {...{ ...shared, column, y }}
            person={people[person]}
            index={person}
            opacity={scene.rows[row]}
          />
        );
      })}
    </>
  );
}
