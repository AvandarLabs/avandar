import { propEq } from "@avandar/utils";
import { OpenRequest } from "./OpenRequest";
import { RequestEntry } from "./RequestEntry";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  look: CoordinationLook;
  type: RoomyType;

  /** Whether the plan was changed, which decides what is still open. */
  isAgreed: boolean;
};

/**
 * Lists what every place asked for. Once the plan is agreed, a caption under
 * the card says which requests no team answers yet.
 */
export function RequestRail({
  input: { places, teams, planLabels, showUnassignedRequests },
  look,
  type,
  isAgreed,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {places.map((place, index) => {
        return (
          <RequestEntry key={place.id} {...{ place, index, look, type }} />
        );
      })}
      {places.map(({ id }, index) => {
        const isOpen = !teams.some(propEq("agreedPlaceId", id));
        return isAgreed && isOpen && showUnassignedRequests ? (
          <OpenRequest
            key={id}
            {...{ index, look, type }}
            placeId={id}
            caption={planLabels.unassigned}
          />
        ) : null;
      })}
    </g>
  );
}
