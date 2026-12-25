import { propEq } from "@avandar/utils";
import { AssignmentRow } from "./AssignmentRow";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { PlanState } from "../coordinationMotion/coordinationPose.types";
import type { CoordinationPlan } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  plan: CoordinationPlan;
  state: PlanState;
  look: CoordinationLook;
  type: RoomyType;
};

/** Lists every team with its service and the place it is assigned to. */
export function AssignmentRail({
  input: { teams, places, markerStyle },
  plan: { movingIndex, targetIndex },
  state,
  look,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {teams.map((team, index) => {
        const isMoving = index === movingIndex;
        const placeIndex =
          isMoving && state === "agreed"
            ? targetIndex
            : places.findIndex(propEq("id", team.initialPlaceId));
        return (
          <AssignmentRow
            key={team.id}
            {...{ team, index, markerStyle, look, type }}
            place={
              isMoving && state === "transit"
                ? undefined
                : { id: places[placeIndex].id, index: placeIndex }
            }
          />
        );
      })}
    </g>
  );
}
