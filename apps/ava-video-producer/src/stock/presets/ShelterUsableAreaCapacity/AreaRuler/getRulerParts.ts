import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { RULER } from "../shelterPlaces.constants";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

/** The lengths of the ruler, all on the scale of the gross area. */
export type RulerParts = {
  /** The length that one tile adds. */
  tileWidth: number;
  /** The whole ruler: the usable area. */
  width: number;
  placeWidth: number;
  /** All whole places together. */
  usedWidth: number;
  /** Where the rest starts, clear of the line of the last place. */
  restLeft: number;
  /** The rest, or 0 if the places use everything up. */
  restWidth: number;
  /** Whether each place is wide enough to be told from its neighbors. */
  hasBoxes: boolean;
};

/** The least of a place that has to show between its lines. */
const LEAST_INSIDE = 3;

/**
 * Divides the ruler. The rest is never thinner than its own line, so that the
 * smallest one can still be seen.
 */
export function getRulerParts({
  input,
  line,
  isRough = false,
}: Readonly<{ input: Input; line: number; isRough?: boolean }>): RulerParts {
  const { sleeping, equivalents, usable, rest } =
    getCapacityFromFloorTiles(input);
  const tileWidth = RULER.fullWidth / input.floorTiles.length;
  const width = tileWidth * sleeping.length;
  const placeWidth =
    usable === 0 ? 0 : (width * input.illustrativeAreaPerPlace) / usable;
  const usedWidth = rest === 0 ? width : placeWidth * equivalents;
  const gap = equivalents === 0 ? 0 : line;
  const inside = Math.max(line, LEAST_INSIDE) + (isRough ? LEAST_INSIDE : 0);
  return {
    tileWidth,
    width,
    placeWidth,
    usedWidth,
    restLeft: RULER.x + usedWidth + gap,
    restWidth: rest === 0 ? 0 : Math.max(width - usedWidth - gap, line),
    hasBoxes: placeWidth - line >= inside,
  };
}
