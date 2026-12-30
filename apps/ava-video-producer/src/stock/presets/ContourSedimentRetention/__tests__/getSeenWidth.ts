import type { PaintedShape, Point, SedimentFrame } from "./SedimentPaint";

function _getDistance({
  point,
  from,
  to,
}: Readonly<{ point: Point; from: Point; to: Point }>): number {
  const run = { x: to.x - from.x, y: to.y - from.y };
  const length = run.x ** 2 + run.y ** 2;
  const along =
    length === 0
      ? 0
      : ((point.x - from.x) * run.x + (point.y - from.y) * run.y) / length;
  const share = Math.min(1, Math.max(0, along));
  return Math.hypot(
    point.x - from.x - share * run.x,
    point.y - from.y - share * run.y,
  );
}

/** Whether a point lies inside a closed outline, by counting crossings. */
function _isInOutline({
  point,
  outline,
}: Readonly<{ point: Point; outline: readonly Point[] }>): boolean {
  const crossings = outline.filter((from, index) => {
    const to = outline[(index + 1) % outline.length];
    return (
      from.y > point.y !== to.y > point.y &&
      point.x <
        from.x + ((point.y - from.y) / (to.y - from.y)) * (to.x - from.x)
    );
  });
  return crossings.length % 2 === 1;
}

/** Whether a shape's line or fill covers one point. */
function _isInkAtPoint({
  shape: { outlines, fill, halfStroke },
  point,
}: Readonly<{ shape: PaintedShape; point: Point }>): boolean {
  return outlines.some((outline) => {
    return (
      (fill !== "none" && _isInOutline({ point, outline })) ||
      (halfStroke > 0 &&
        outline.slice(1).some((to, index) => {
          return (
            _getDistance({ point, from: outline[index], to }) <= halfStroke
          );
        }))
    );
  });
}

/** Distance between two readings of what a viewer sees along a line. */
const SIGHT_STEP = 0.05;

/** One level line across a drawn frame, and the mark to look for on it. */
type SightLine = {
  frame: SedimentFrame;
  marker: string;
  y: number;
  from: number;
  to: number;
};

/**
 * How much of a level line shows one marked shape with nothing painted over
 * it. A mark hidden under a later shape is not seen however wide it is.
 */
export function getSeenWidth({
  frame,
  marker,
  y,
  from,
  to,
}: Readonly<SightLine>): number {
  const numSteps = Math.round((to - from) / SIGHT_STEP);
  const seen = Array.from({ length: numSteps }, (_, index) => {
    return { x: from + (index + 0.5) * SIGHT_STEP, y };
  }).filter((point) => {
    // Later shapes paint over earlier ones.
    const top = frame.shapes
      .filter((shape) => {
        return _isInkAtPoint({ shape, point });
      })
      .at(-1);
    return top !== undefined && marker in top.markers;
  });
  return seen.length * SIGHT_STEP;
}
