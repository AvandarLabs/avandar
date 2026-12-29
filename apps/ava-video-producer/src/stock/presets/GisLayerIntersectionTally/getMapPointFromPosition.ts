import { MAP } from "./layerPlaces.constants";

/** Where a position in the data lies on the stage. */
export function getMapPointFromPosition([x, y]: readonly [number, number]): {
  x: number;
  y: number;
} {
  return { x: MAP.x + x * MAP.unitX, y: MAP.y + y * MAP.unitY };
}
