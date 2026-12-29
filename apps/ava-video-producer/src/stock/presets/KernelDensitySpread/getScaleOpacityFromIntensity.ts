/**
 * How strongly the accent shows a value of the field: not at all for none, and
 * as the theme draws a wash up to the top of the scale. The cells and the scale
 * both use it, so a color means the same value in both.
 */
export function getScaleOpacityFromIntensity({
  intensity,
  legendMaximum,
  wash,
}: Readonly<{
  intensity: number;
  legendMaximum: number;
  /** The theme's strength of a wash. */
  wash: (opacity: number) => number;
}>): number {
  return wash(Math.min(1, intensity / legendMaximum));
}
