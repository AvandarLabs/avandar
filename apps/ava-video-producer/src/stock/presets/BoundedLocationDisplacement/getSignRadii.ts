import { SIGN } from "./displacementPlaces.constants";

/**
 * The size of the sign of every place. Several on one place go around each
 * other, so that none of them hides another.
 */
export function getSignRadii(
  places: ReadonlyArray<Readonly<{ x: number; y: number }>>,
): number[] {
  return places.map((place, index) => {
    const numBefore = places.slice(0, index).filter(({ x, y }) => {
      return x === place.x && y === place.y;
    }).length;
    return SIGN.radius + numBefore * SIGN.ringStep;
  });
}
