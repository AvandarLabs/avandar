import { MAP } from "./setbackPlaces.constants";

/** A box in units of the input or of the canvas. */
export type Box = { x: number; y: number; width: number; height: number };

/**
 * Where a box of the input lies on the canvas. Everything on the map is
 * placed with it, so that one scale holds in both directions.
 */
export function getMapBoxFromRect({ x, y, width, height }: Readonly<Box>): Box {
  return {
    x: MAP.x + x * MAP.unit,
    y: MAP.y + y * MAP.unit,
    width: width * MAP.unit,
    height: height * MAP.unit,
  };
}
