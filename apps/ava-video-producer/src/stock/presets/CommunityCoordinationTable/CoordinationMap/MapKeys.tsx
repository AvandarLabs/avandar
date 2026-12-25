import { PlaceKey } from "../PlaceKey/PlaceKey";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { CoordinationPlan } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = {
  places: Input["places"];
  letterPoints: CoordinationPlan["letterPoints"];
  look: CoordinationLook;
};

/** Names every place on the map with its key, over the rods that pass it. */
export function MapKeys({
  places,
  letterPoints,
  look,
}: Readonly<Props>): ReactNode {
  return places.map((place, index) => {
    return (
      <g key={place.id} data-map-key={place.id}>
        <PlaceKey
          {...letterPoints[index]}
          {...{ look, placeIndex: index, part: "data-map-key" }}
          slotId={`places.${index}.mapKey`}
          fieldPath={["places", index]}
        />
      </g>
    );
  });
}
