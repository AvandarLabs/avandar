import { toRgba } from "@mantine/core";

/**
 * How far a stroke insets the box a label must fit inside. A stroke that
 * paints anything, however faint, insets by its full `inset`. A stroke whose
 * opacity or colour alpha is 0 paints nothing and insets nothing. `#rrggbbaa`
 * and comma-separated rgb() and rgba() alphas are read. Any other colour form
 * counts as opaque, which keeps the inset.
 */
export function getStrokeInsetFromPaint({
  inset,
  opacity,
  color,
}: Readonly<{ inset: number; opacity: number; color: string }>): number {
  return opacity > 0 && toRgba(color).a > 0 ? inset : 0;
}
