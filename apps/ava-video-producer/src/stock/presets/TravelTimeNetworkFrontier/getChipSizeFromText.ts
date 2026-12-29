import { CHIP } from "./networkPlaces.constants";

/** Half the size of the frame around a cost, by how many digits it has. */
export function getChipSizeFromText(text: string): {
  halfWidth: number;
  halfHeight: number;
} {
  const halfWidth = CHIP.halfWidths[Math.min(text.length, 2) - 1];
  return { halfWidth, halfHeight: CHIP.halfHeight };
}
