import { cacheByContent } from "../../caching/cacheByContent/cacheByContent";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { AssignmentRail } from "./AssignmentRail/AssignmentRail";
import { DEFAULT_INPUT } from "./CommunityCoordinationTable.fixtures";
import { useCoordinationLook } from "./coordinationLook/useCoordinationLook";
import { CoordinationMap } from "./CoordinationMap/CoordinationMap";
import { MapKeys } from "./CoordinationMap/MapKeys";
import { useCoordinationPose } from "./coordinationMotion/useCoordinationPose";
import { CoordinationPeople } from "./CoordinationPeople/CoordinationPeople";
import { getCoordinationPlan } from "./coordinationPlan/getCoordinationPlan";
import { getPlaceCenter } from "./coordinationPlan/getPlaceCenter";
import { getRailRooms, getRequestLayout } from "./coordinationRailHelpers";
import { PlanCopy } from "./PlanCopy";
import { DockLight } from "./PromptLight/DockLight";
import { KeyLight } from "./PromptLight/KeyLight";
import { RequestRail } from "./RequestRail/RequestRail";
import { TeamMarkers } from "./TeamMarkers/TeamMarkers";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** The way around the standing markers takes a search, so it is kept. */
const getPlan = cacheByContent(getCoordinationPlan);

/**
 * One request leads to one moved team. A community representative points out a
 * request, a handler carries one team's marker to that place, and on the frame
 * it lands the map, the list and the header change together.
 */
export function CommunityCoordinationTable({
  input = DEFAULT_INPUT,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { places, teams } = input;
  const look = useCoordinationLook(accent);
  const type = useRoomyType({ step: "3xs", rooms: getRailRooms(input) });
  const plan = getPlan({ places, teams });
  const pose = useCoordinationPose({ plan, frame });
  const { targetIndex, carryPath, letterPoints } = plan;
  const target = places[targetIndex];
  const isAgreed = pose.state === "agreed";
  const light = {
    placeId: target.id,
    color: look.places[targetIndex].line,
    light: pose.light,
    look,
  };
  return (
    <g>
      <CoordinationMap {...{ places, look }} />
      <DockLight
        {...light}
        center={getPlaceCenter(target)}
        slot={carryPath[carryPath.length - 1]}
      />
      <CoordinationPeople {...{ pose, look }} />
      <MapKeys {...{ places, letterPoints, look }} />
      <TeamMarkers {...{ input, plan, pose, look }} />
      <RequestRail {...{ input, look, type, isAgreed }} />
      <AssignmentRail {...{ input, plan, look, type }} state={pose.state} />
      <KeyLight
        {...light}
        keys={[getRequestLayout(targetIndex).key, letterPoints[targetIndex]]}
      />
      <PlanCopy {...{ input, isAgreed }} />
    </g>
  );
}
