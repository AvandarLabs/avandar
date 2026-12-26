import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPersonNamePlace } from "./namePlaceHelpers";
import { PersonTag } from "./PersonTag";
import { RosterFigure } from "./RosterFigure";
import { RosterName } from "./RosterName";
import { ROSTER_COLUMNS } from "./rosterPlaces.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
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
  /** The size of the names of all people. */
  nameSize: FitTextSize;
  accent: string;
};

/**
 * One person. Once the clinic is there, people with a slot take its number
 * and the accent color, and people without one the color for what still needs
 * attention.
 */
export function RosterPerson(props: Readonly<Props>): ReactNode {
  const { person, index, slotNumber, column, y, pitch, bookings } = props;
  const { opacity, nameSize, accent } = props;
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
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
          x={ROSTER_COLUMNS[column].markX}
          status={slotId === null ? highlight : accent}
        />
      </g>
      <RosterName
        place={getPersonNamePlace({ index, label, column, y, pitch })}
        fontSize={nameSize}
      />
    </g>
  );
}
