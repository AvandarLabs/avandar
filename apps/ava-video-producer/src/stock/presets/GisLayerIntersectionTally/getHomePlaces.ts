import {
  getMapBadgePlaces,
  type MapBadgePlaces,
} from "../../geography/getMapBadgePlaces/getMapBadgePlaces";
import { getMapPointFromPosition } from "./getMapPointFromPosition";
import { BADGE, BADGE_AREA } from "./layerPlaces.constants";
import type { Input } from "./GisLayerIntersectionTally.schema";

type MapPoint = ReturnType<typeof getMapPointFromPosition>;

/**
 * Where the homes lie on the stage, and where their numbers stand. They only
 * depend on the input.
 */
export function getHomePlaces({
  households,
  layers,
}: Readonly<Pick<Input, "households" | "layers">>): MapBadgePlaces & {
  points: MapPoint[];
} {
  const points = households.map(({ x, y }) => {
    return getMapPointFromPosition([x, y]);
  });
  const borders = layers.map(({ polygon }) => {
    return polygon.map(getMapPointFromPosition);
  });
  const places = getMapBadgePlaces({
    points,
    borders,
    area: BADGE_AREA,
    badgeRadius: BADGE.room,
    pointRadius: BADGE.dot,
  });
  return { ...places, points };
}
