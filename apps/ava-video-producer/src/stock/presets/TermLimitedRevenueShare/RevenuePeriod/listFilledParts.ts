import { BAR } from "../revenueLayout.constants";

/** One part of a bar as far as the bar is filled, in bar units. */
export type FilledPart = {
  /** Its left edge, from the zero of the bar. */
  start: number;
  /** How much of it can be seen. */
  width: number;
};

/**
 * What one window over a bar shows of its parts. The parts lie edge to edge,
 * and the window opens from the zero of the bar, so there is never a hole
 * between two of them.
 */
export function listFilledParts({
  amounts,
  total,
  reveal,
}: Readonly<{
  /** The parts, from the left. */
  amounts: readonly number[];
  /** What the whole bar stands for. */
  total: number;
  /** How far the window is open, from 0 to 1. */
  reveal: number;
}>): FilledPart[] {
  return amounts.map((amount, portion) => {
    const before = amounts.slice(0, portion).reduce((sum, value) => {
      return sum + value;
    }, 0);
    const start = (before * BAR.width) / total;
    const width = (amount * BAR.width) / total;
    const open = BAR.width * reveal - start;
    return { start, width: Math.max(0, Math.min(width, open)) };
  });
}
