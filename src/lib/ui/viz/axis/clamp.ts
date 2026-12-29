/** Limits a number to the range from `low` to `high`. */
export function clamp({
  value,
  low,
  high,
}: Readonly<{ value: number; low: number; high: number }>): number {
  return Math.max(low, Math.min(high, value));
}
