import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PersonTag } from "./PersonTag";
import { RosterFigure } from "./RosterFigure";
import { RosterName } from "./RosterName";
import { ROSTER_COLUMNS } from "./rosterPlaces.constants";
import type { RosterColumn } from "../getClinicLayoutFromInput";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  person: Input["people"][number];
  index: number;
  /** The number of the person's slot. Undefined for someone without one. */
  slotNumber?: number;
  column: RosterColumn;
  y: number;
  pitch: number;
  /** How far the row has come in. */
  opacity: number;
  /** How far the bookings have come in. Undefined before they are known. */
  bookings: number | undefined;
  accent: string;
};

/** Any name of a person fits on two lines of this width. */
const NAME_WIDTH = 187;
const NAME_SIZE = 12;

/**
 * One person. Once the clinic is there, people with a slot take its number
 * and the accent color, and people without one the color for what still needs
 * attention.
 */
export function RosterPerson(props: Readonly<Props>): ReactNode {
  const { person, index, slotNumber, column, y, pitch, bookings } = props;
  const { opacity, accent } = props;
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const { markX, nameX } = ROSTER_COLUMNS[column];
  const { id, label, slotId } = person;
  return (
    <g
      data-person-id={id}
      data-slot-reference={slotId ?? undefined}
      data-unbooked={slotId === null}
      opacity={opacity}
    >
      {slotId !== null && slotNumber !== undefined && bookings !== undefined ? (
        <PersonTag
          {...{ slotId, slotNumber, index, y, accent }}
          opacity={bookings}
        />
      ) : undefined}
      <g data-person-glyph={id}>
        <RosterFigure
          {...{ y, bookings }}
          x={markX}
          status={slotId === null ? highlight : accent}
        />
      </g>
      <RosterName
        {...{ y, pitch }}
        text={label}
        x={nameX}
        width={NAME_WIDTH}
        fontSize={NAME_SIZE}
        fit={{
          slotId: `people.${index}.label`,
          fieldPath: ["people", index, "label"],
        }}
      />
    </g>
  );
}
