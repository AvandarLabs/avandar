import type { Input } from "./BoundedLocationDisplacement.schema";

/**
 * A location as it is given out. It has no true place and no offset, so
 * nothing that is drawn from it can tell them.
 */
export type DisplayPlace = { id: string; label: string; x: number; y: number };

/** Decimals that are kept. The rest is rounding from adding the offset. */
const NUM_DECIMALS = 9;

function _getWithoutRounding(value: number): number {
  return Number(value.toFixed(NUM_DECIMALS));
}

/** The moved places, and nothing else about the locations but their names. */
export function getDisplayPlacesFromLocations(
  locations: Input["locations"],
): DisplayPlace[] {
  return locations.map(({ id, label, x, y, offsetX, offsetY }) => {
    return {
      id,
      label,
      x: _getWithoutRounding(x + offsetX),
      y: _getWithoutRounding(y + offsetY),
    };
  });
}
