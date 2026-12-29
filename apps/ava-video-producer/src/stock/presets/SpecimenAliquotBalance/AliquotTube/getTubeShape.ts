import type { SketchShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";

/** Where the liquid of every tube stands, and how tall one unit of it is. */
export const TUBE_SCALE = {
  /** The bottom of the liquid. */
  base: 270,
  /** The height of one unit of volume. */
  unitHeight: 9,
};

/**
 * The wall of the tube around a center line, for `AliquotTubeOutline` and
 * `ActiveTubeOutline`. All tubes are the same size, so equal levels mean equal
 * volumes.
 */
export function getTubeShape(x: number): SketchShape {
  return {
    kind: "path",
    d: `M${x - 25} 148 V262 Q${x - 25} 278 ${x} 278 Q${x + 25} 278 ${x + 25} 262 V148 Z`,
  };
}
