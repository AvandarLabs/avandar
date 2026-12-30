type Point = { x: number; y: number };

/**
 * How round the corner is where a value turns up into its column. A rounder
 * one would cut across the name of the row, left of the first column.
 */
const LARGEST_CORNER = 9;

/**
 * The point a value has reached on its way: level out of its section, round a
 * corner in its own column, and straight up into the cell. It never leaves
 * its column again, so no neighbor is in its way there.
 */
export function getWayPosition({
  start,
  end,
  progress,
}: Readonly<{ start: Point; end: Point; progress: number }>): Point {
  const corner = Math.min(LARGEST_CORNER, end.x - start.x, start.y - end.y);
  const level = end.x - start.x - corner;
  const curve = (Math.PI / 2) * corner;
  const upright = start.y - end.y - corner;
  const way = progress * (level + curve + upright);
  if (way <= level) {
    return { x: start.x + way, y: start.y };
  }
  if (way < level + curve) {
    const angle = (way - level) / corner;
    return {
      x: end.x - corner * (1 - Math.sin(angle)),
      y: start.y - corner * (1 - Math.cos(angle)),
    };
  }
  return { x: end.x, y: start.y - corner - (way - level - curve) };
}
