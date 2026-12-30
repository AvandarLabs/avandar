import { MAP } from "./catchmentPlaces.constants";

/** Where a place of the data lies on the stage. */
export function getMapPointFromPosition([x, y]: readonly [number, number]): {
  x: number;
  y: number;
} {
  return { x: MAP.x + x * MAP.unitX, y: MAP.y + y * MAP.unitY };
}
