import type { ServicePlace } from "./getServiceAccessLayout/getServiceAccessLayout";

/** The height of a floor that is drawn from left to right, at one place. */
export function getServiceFloorYFromX({
  x,
  floor,
}: Readonly<{ x: number; floor: readonly ServicePlace[] }>): number {
  const nextIndex = floor.findIndex((corner) => {
    return corner.x >= x;
  });
  if (nextIndex <= 0) {
    return floor.at(nextIndex)!.y;
  }
  const [from, to] = [floor[nextIndex - 1], floor[nextIndex]];
  return from.y + ((x - from.x) * (to.y - from.y)) / (to.x - from.x);
}
