import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { getRowLayout } from "../coordinationRailHelpers";
import { RowMarker } from "./RowMarker";
import { RowPlace } from "./RowPlace";
import { TransitSign } from "./TransitSign";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { ReactNode } from "react";

type Props = {
  team: Input["teams"][number];
  index: number;

  /** The place the team is assigned to, or none while its marker is lifted. */
  place: Readonly<{ id: string; index: number }> | undefined;
  markerStyle: Input["markerStyle"];
  look: CoordinationLook;
  type: RoomyType;
};

/**
 * One team's row: its marker, its name and its service, and an arrow to the
 * key of its place. While its marker is in the air the row keeps its words,
 * and a neutral sign stands where the place was.
 */
export function AssignmentRow({
  team,
  index,
  place,
  markerStyle,
  look,
  type,
}: Readonly<Props>): ReactNode {
  const { marker, arrow, key, name, service } = getRowLayout(index);
  return (
    <g data-team-legend={team.id} data-assignment-place={place?.id}>
      <RowMarker
        {...{ index, box: marker, markerStyle, look }}
        color={place ? look.places[place.index].line : look.sign}
      />
      {place ? (
        <RowPlace
          {...{ teamIndex: index, placeIndex: place.index }}
          {...{ arrow, center: key, look }}
        />
      ) : (
        <TransitSign {...{ ...key, look }} />
      )}
      {(["label", "serviceLabel"] as const).map((field) => {
        return (
          <RoomyLabel
            key={field}
            text={team[field]}
            fit={{
              slotId: `teams.${index}.${field}`,
              fieldPath: ["teams", index, field],
            }}
            {...(field === "label" ? name : service)}
            type={type}
          />
        );
      })}
    </g>
  );
}
