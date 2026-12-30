import { propEq } from "@avandar/utils";
import { getCarryPath } from "./getCarryPath";
import { getMapLetterPoints } from "./getMapLetterPoints";
import { getMarkerSlot } from "./getMarkerSlot";
import { getPlaceCenter } from "./getPlaceCenter";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationPlan, StagePoint } from "./coordinationPlan.types";

type Options = Pick<Input, "places" | "teams">;

/** Finds the slots of the markers that stay where they are. */
function _getStandingSlots({
  places,
  teams,
  movingIndex,
}: Readonly<Options & { movingIndex: number }>): readonly StagePoint[] {
  return teams.flatMap((team, teamIndex) => {
    const place = places.find(propEq("id", team.initialPlaceId));
    return teamIndex === movingIndex || !place
      ? []
      : [getMarkerSlot({ place, teamIndex })];
  });
}

/** Finds on which side of a place's center a slot is: -1 or 1 on each axis. */
function _getCorner({
  slot,
  center,
}: Readonly<Record<"slot" | "center", StagePoint>>): StagePoint {
  return {
    x: Math.sign(slot.x - center.x),
    y: Math.sign(slot.y - center.y),
  };
}

/**
 * Plans the one move of an input before anything is drawn: who moves, the free
 * slot reserved at the target, and a way there past the markers that stay.
 */
export function getCoordinationPlan({
  places,
  teams,
}: Options): CoordinationPlan {
  const movingIndex = teams.findIndex((team) => {
    return team.initialPlaceId !== team.agreedPlaceId;
  });
  const { initialPlaceId, agreedPlaceId } = teams[movingIndex];
  const originIndex = places.findIndex(propEq("id", initialPlaceId));
  const targetIndex = places.findIndex(propEq("id", agreedPlaceId));
  const from = getMarkerSlot({
    place: places[originIndex],
    teamIndex: movingIndex,
  });
  const to = getMarkerSlot({
    place: places[targetIndex],
    teamIndex: movingIndex,
  });
  const standing = _getStandingSlots({ places, teams, movingIndex });
  const centers = places.map(getPlaceCenter);
  const { carryPath, grip } = getCarryPath({
    from,
    to,
    standing,
    places: centers,
    otherPlaces: centers.filter((_center, index) => {
      return index !== originIndex && index !== targetIndex;
    }),
    corner: _getCorner({ slot: from, center: centers[originIndex] }),
  });
  return {
    movingIndex,
    originIndex,
    targetIndex,
    carryPath,
    grip,
    letterPoints: getMapLetterPoints({
      centers,
      slots: [from, to, ...standing],
      carryPath,
      grip,
    }),
  };
}
