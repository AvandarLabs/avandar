/**
 * How full a part is, from 0 to 1. The chosen parts fill from left to right.
 * Those after them stay empty, because the choice never gets that far.
 */
export function getPartFill({
  choice,
  index,
  numerator,
}: Readonly<{
  /** How much of all chosen parts is full. */
  choice: number;
  index: number;
  numerator: number;
}>): number {
  return Math.min(1, Math.max(0, choice * numerator - index));
}
