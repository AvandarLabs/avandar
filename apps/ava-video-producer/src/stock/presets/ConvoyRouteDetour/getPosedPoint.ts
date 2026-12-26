import type { ConvoyPoint, ConvoyPose } from "./convoyPathHelpers";

const OUTLINES: Record<"truck" | "cargo-bike", number[][][]> = {
  truck: [
    [
      [-21, -15],
      [5, -15],
      [5, -10],
      [16, -10],
      [23, 0],
      [23, 9],
      [-21, 9],
      [-21, -15],
    ],
    [
      [7, -8],
      [14, -8],
      [19, 0],
      [7, 0],
      [7, -8],
    ],
  ],
  "cargo-bike": [
    [
      [-18, 8],
      [-6, -8],
      [8, 8],
      [-18, 8],
    ],
    [
      [-6, -8],
      [14, -8],
      [21, 8],
    ],
    [
      [12, -13],
      [19, -13],
    ],
    [
      [-9, -12],
      [-2, -12],
    ],
    [
      [-23, -17],
      [-10, -17],
      [-10, -4],
      [-23, -4],
      [-23, -17],
    ],
  ],
};

/** The shapes of a vehicle around its place on the road. */
export const CONVOY_VEHICLE = {
  /** The lines of its body, facing right. */
  outlines: OUTLINES,
  /** How far its wheels are ahead of its place. */
  wheels: [-14, 16],
  /** How far its wheels are below its place. */
  axleY: 10,
  /** The radius of a wheel. */
  wheelRadius: 6,
};

/** Drops the rounding error a turn leaves behind once it is over. */
function _getRounded(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * A point of the vehicle, drawn facing right, as the pose turns it. Read by
 * `ConvoyVehicle` and by `getLandmarkPlaces`, which keeps out of its way.
 */
export function getPosedPoint({
  x,
  y,
  pose: { facing, tilt },
}: Readonly<{ x: number; y: number; pose: ConvoyPose }>): ConvoyPoint {
  const turned = x * facing;
  return {
    x: _getRounded(turned * Math.cos(tilt) - y * Math.sin(tilt)),
    y: _getRounded(turned * Math.sin(tilt) + y * Math.cos(tilt)),
  };
}
