import { getServiceFloorYFromX } from "./getServiceFloorYFromX";
import type { ServicePlace } from "./getServiceAccessLayout/getServiceAccessLayout";

/**
 * How high the middle of a wheel is that rests on a floor of straight pieces.
 * It touches the piece it is on, and clears the corners on both sides of it.
 */
export function getServiceWheelCenterYFromWheelGeometry({
  x,
  radius,
  floor,
}: Readonly<{
  x: number;
  /** The wheel's radius, half its stroke included. */
  radius: number;
  floor: readonly ServicePlace[];
}>): number {
  return Math.min(
    ...floor.slice(1).map((to, index) => {
      const from = floor[index];
      const slope = (to.y - from.y) / (to.x - from.x);
      const minimumX = Math.max(x - radius, from.x);
      const maximumX = Math.min(x + radius, to.x);
      if (minimumX > maximumX) {
        return Infinity;
      }
      const tangentX = Math.max(
        minimumX,
        Math.min(maximumX, x - (slope * radius) / Math.hypot(1, slope)),
      );
      return (
        getServiceFloorYFromX({ x: tangentX, floor }) -
        Math.sqrt(Math.max(0, radius * radius - (tangentX - x) ** 2))
      );
    }),
  );
}
