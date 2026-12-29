import {
  getMapBadgePlaces,
  type MapBadgePlaces,
} from "../../geography/getMapBadgePlaces/getMapBadgePlaces";
import { BADGE, MAP } from "./catchmentPlaces.constants";
import { getMapPointFromPosition } from "./getMapPointFromPosition";
import type { Input } from "./CatchmentUnionGaps.schema";

type MapPoint = ReturnType<typeof getMapPointFromPosition>;

/**
 * Where the homes lie on the stage, and where their numbers stand. They only
 * depend on the input.
 */
export function getHomePlaces({
  households,
  catchments,
}: Readonly<Pick<Input, "households" | "catchments">>): MapBadgePlaces & {
  points: MapPoint[];
} {
  const points = households.map(({ x, y }) => {
    return getMapPointFromPosition([x, y]);
  });
  const borders = catchments.map(({ polygon }) => {
    return polygon.map(getMapPointFromPosition);
  });
  const places = getMapBadgePlaces({
    points,
    borders,
    area: MAP.card,
    badgeRadius: BADGE.room,
    pointRadius: BADGE.dotRoom,
  });
  return { ...places, points };
}
