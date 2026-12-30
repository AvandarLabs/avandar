import type { Input } from "./KernelDensitySpread.schema";

/** One cell of the field, by its center on the grid. */
export type KernelCell = { x: number; y: number; intensity: number };

/**
 * The field, row by row: at the center of every cell the sum of what the
 * points spread there. A point counts fully on its own place and less in a
 * straight line up to the radius. Nothing is normalized. `shares` says how
 * much of each point has been added, from 0 to 1, or all of it when left out.
 */
export function getKernelCells({
  input: { points, gridSize },
  radius,
  shares,
}: Readonly<{
  input: Pick<Input, "points" | "gridSize">;
  radius: number;
  shares?: readonly number[];
}>): KernelCell[] {
  return Array.from({ length: gridSize ** 2 }, (_, index) => {
    const x = (((index % gridSize) + 0.5) * 100) / gridSize;
    const y = ((Math.floor(index / gridSize) + 0.5) * 100) / gridSize;
    const intensity = points.reduce((sum, point, pointIndex) => {
      const reach = 1 - Math.hypot(x - point.x, y - point.y) / radius;
      const share = shares ? shares[pointIndex] : 1;
      return sum + point.weight * Math.max(0, reach) * share;
    }, 0);
    return { x, y, intensity };
  });
}
