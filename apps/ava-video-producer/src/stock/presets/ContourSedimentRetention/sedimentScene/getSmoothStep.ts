/**
 * How far `value` is between two edges, from 0 to 1, leaving the first and
 * reaching the second without a corner. For shapes in space, such as the rise
 * of the lane over the treatment. Moves in time ease on the theme's curves.
 */
export function getSmoothStep({
  value,
  from,
  to,
}: Readonly<{ value: number; from: number; to: number }>): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}
