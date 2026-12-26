import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { getRequestLayout } from "../coordinationRailHelpers";
import { PlaceKey } from "../PlaceKey/PlaceKey";
import { RequestCard } from "./RequestCard";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { ReactNode } from "react";

type Props = {
  place: Input["places"][number];
  index: number;
  look: CoordinationLook;
  type: RoomyType;
};

/**
 * A place with its key and the card with its request. It looks the same from
 * the first frame to the last, whoever is sent there.
 */
export function RequestEntry({
  place,
  index,
  look,
  type,
}: Readonly<Props>): ReactNode {
  const { key, name } = getRequestLayout(index);
  return (
    <g data-request={place.id}>
      <PlaceKey
        {...{ ...key, look, placeIndex: index, part: "data-place-key" }}
        slotId={`places.${index}.key`}
        fieldPath={["places", index]}
      />
      <RoomyLabel
        text={place.label}
        fit={{
          slotId: `places.${index}.label`,
          fieldPath: ["places", index, "label"],
        }}
        {...{ ...name, type }}
      />
      <RequestCard {...{ place, index, look, type }} />
    </g>
  );
}
