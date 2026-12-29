/** A value of the field in two decimals, or a bare 0 where there is none. */
export function getIntensityTextFromIntensity(intensity: number): string {
  return intensity === 0 ? "0" : intensity.toFixed(2);
}
