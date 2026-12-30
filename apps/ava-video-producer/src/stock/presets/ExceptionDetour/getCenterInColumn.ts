/** Moves a label's middle as little as it takes to stay in a column. */
export function getCenterInColumn({
  center,
  width,
  left,
  right,
}: Readonly<{
  center: number;
  width: number;
  left: number;
  right: number;
}>): number {
  return Math.max(left + width / 2, Math.min(right - width / 2, center));
}
