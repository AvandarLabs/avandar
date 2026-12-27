import { useMemo } from "react";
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
 * depend on the input, so they are worked out once for all frames.
 */
export function useHomePlaces({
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
  const geography = JSON.stringify({ points, borders });
  const places = useMemo(() => {
    return getMapBadgePlaces({
      ...JSON.parse(geography),
      area: BADGE_AREA,
      badgeRadius: BADGE.room,
      pointRadius: BADGE.dot,
    });
  }, [geography]);
  return { ...places, points };
}
