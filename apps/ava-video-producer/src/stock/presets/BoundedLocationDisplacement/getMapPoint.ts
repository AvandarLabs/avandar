import { MAP_FRAME, MAP_UNIT } from "./displacementPlaces.constants";

/** The two maps: with the true places, and with what is given out. */
export type DisplacementMap = "local" | "display";

/** Where a place lies on the stage, on one of the two maps. */
export function getMapPoint({
  map,
  x,
  y,
}: Readonly<{ map: DisplacementMap; x: number; y: number }>): {
  x: number;
  y: number;
} {
  const left = map === "local" ? MAP_FRAME.localX : MAP_FRAME.displayX;
  return {
    x: left + MAP_FRAME.padding + x * MAP_UNIT,
    y: MAP_FRAME.y + MAP_FRAME.padding + y * MAP_UNIT,
  };
}
