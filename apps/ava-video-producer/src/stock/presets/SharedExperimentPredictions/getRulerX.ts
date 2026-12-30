import { EXPERIMENT_PLACES } from "./experimentPlaces.constants";

const { x, width } = EXPERIMENT_PLACES.ruler;

/**
 * Where a distance is on the ruler. Flags, their lines, the brackets, the
 * ball and the mark at its stop all read this one scale.
 */
export function getRulerX({
  distance,
  maximum,
}: Readonly<{ distance: number; maximum: number }>): number {
  return x + (width * distance) / maximum;
}
