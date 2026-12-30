import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RosterPerson } from "./RosterPerson";
import { RosterRule } from "./RosterRule";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { RosterLayout } from "../getClinicLayoutFromInput";
import type { ClinicScene } from "../getClinicSceneFromFrame";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  people: Input["people"];
  layout: RosterLayout;
  scene: Pick<ClinicScene, "rows" | "bookings">;
  /** The size of the names of all people. */
  nameSize: FitTextSize;
  accent: string;
};

/** Everyone without a slot, under a line of their own. */
export function UnbookedPeople({
  people,
  layout: { pitch, unbooked, dividerY },
  scene: { rows, bookings },
  nameSize,
  accent,
}: Readonly<Props>): ReactNode {
  const { line } = GraphicThemeHooks.useGraphicTokens().color;
  if (unbooked.length === 0) {
    return undefined;
  }
  return (
    <>
      <g data-unbooked-rule="group" opacity={rows[unbooked[0].row]}>
        <RosterRule y={dividerY} line="divider" color={line} />
      </g>
      {unbooked.map(({ person, row, column, y }) => {
        return (
          <RosterPerson
            key={people[person].id}
            {...{ pitch, nameSize, accent, bookings, column, y }}
            person={people[person]}
            index={person}
            opacity={rows[row]}
          />
        );
      })}
    </>
  );
}
