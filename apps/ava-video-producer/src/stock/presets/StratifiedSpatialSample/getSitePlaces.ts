import {
  getMapBadgePlaces,
  type MapBadgePlaces,
} from "../../geography/getMapBadgePlaces/getMapBadgePlaces";
import { getMapPointFromPosition } from "./getMapPointFromPosition";
import { BADGE, MAP } from "./samplePlaces.constants";
import type { Input } from "./StratifiedSpatialSample.schema";

type MapPoint = ReturnType<typeof getMapPointFromPosition>;

/**
 * Where the sites lie on the stage, and where their numbers stand. They only
 * depend on the input.
 */
export function getSitePlaces({
  sites,
  strata,
}: Readonly<Pick<Input, "sites" | "strata">>): MapBadgePlaces & {
  points: MapPoint[];
} {
  const points = sites.map(({ x, y }) => {
    return getMapPointFromPosition([x, y]);
  });
  const borders = strata.map(({ polygon }) => {
    return polygon.map(getMapPointFromPosition);
  });
  const places = getMapBadgePlaces({
    points,
    borders,
    area: MAP.card,
    badgeRadius: BADGE.room,
    pointRadius: BADGE.halo,
  });
  return { ...places, points };
}
