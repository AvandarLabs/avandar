import { FRACTION_PLACES } from "./fractionPlaces.constants";

/** One equal part of a material, measured from the material's middle. */
export type PartPlace = {
  index: number;
  left: number;
  center: number;
  width: number;
};

/**
 * The equal parts of a material from left to right. The material, its fills,
 * its marks and the hand on it all use these places.
 */
export function getPartPlaces(denominator: number): PartPlace[] {
  const { width: whole } = FRACTION_PLACES.material;
  const width = whole / denominator;
  return Array.from({ length: denominator }, (_, index) => {
    const left = index * width - whole / 2;
    return { index, left, center: left + width / 2, width };
  });
}
