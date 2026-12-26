/** A corner or an end of a route, in canvas units. */
export type RoutePoint = { x: number; y: number };

/** An SVG rectangle in canvas units. */
export type RouteBox = { x: number; y: number; width: number; height: number };

/** A route as far as it is drawn: a line that ends in an arrowhead. */
export type RouteShape = {
  /** The whole line, up to the base of the arrowhead. */
  line: string;
  /** The same line as one stroke per straight piece, closed at its corners. */
  strokes: string;
  /** Share of the line that is drawn, from 0 to 1. */
  lineShare: number;
  /** The room of the drawn part of the line, one box per straight piece. */
  drawnBoxes: RouteBox[];
  /** The arrowhead as far as it has grown. Undefined before it starts. */
  head: string | undefined;
};

type RoutePiece = { from: RoutePoint; to: RoutePoint; length: number };

/** How far an arrowhead reaches beyond the line on each side and in front. */
const HEAD_REACH = { side: 5, front: 8 } as const;
/** Room beside a hand-drawn line, which strays a little less than this. */
const STRAY = 2;

function _getPieces(points: readonly RoutePoint[]): RoutePiece[] {
  return points.slice(1).map((to, index) => {
    const from = points[index];
    return { from, to, length: Math.hypot(to.x - from.x, to.y - from.y) };
  });
}

/** The point some way along a straight piece, counted from its start. */
function _getPointOnPiece({
  piece: { from, to, length },
  distance,
}: Readonly<{ piece: RoutePiece; distance: number }>): RoutePoint {
  const share = distance / length;
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

function _getLength(pieces: readonly RoutePiece[]): number {
  return pieces.reduce((sum, { length }) => {
    return sum + length;
  }, 0);
}

/** The room of a horizontal or vertical line, up to its tip and no further. */
function _getBox({
  from,
  tip,
  margin,
}: Readonly<{
  from: RoutePoint;
  tip: RoutePoint;
  margin: number;
}>): RouteBox {
  const getSpan = (axis: "x" | "y"): { start: number; size: number } => {
    const direction = Math.sign(tip[axis] - from[axis]);
    const back = from[axis] - direction * margin;
    return direction === 0
      ? { start: back - margin, size: 2 * margin }
      : { start: Math.min(back, tip[axis]), size: Math.abs(tip[axis] - back) };
  };
  const [horizontal, vertical] = [getSpan("x"), getSpan("y")];
  return {
    x: horizontal.start,
    y: vertical.start,
    width: horizontal.size,
    height: vertical.size,
  };
}

function _getDrawnBoxes({
  pieces,
  drawn,
  margin,
}: Readonly<{
  pieces: readonly RoutePiece[];
  drawn: number;
  margin: number;
}>): RouteBox[] {
  return pieces.flatMap((piece, index) => {
    const left = drawn - _getLength(pieces.slice(0, index));
    if (left <= 0) {
      return [];
    }
    const distance = Math.min(piece.length, left);
    const tip = _getPointOnPiece({ piece, distance });
    return [_getBox({ from: piece.from, tip, margin })];
  });
}

/**
 * Hand-drawn strokes end square on their last point, which leaves a notch
 * outside every corner. So each piece starts half a line's width early.
 */
function _getStrokes({
  pieces,
  strokeWidth,
}: Readonly<{ pieces: readonly RoutePiece[]; strokeWidth: number }>): string {
  return pieces
    .map((piece, index) => {
      const start = _getPointOnPiece({
        piece,
        distance: index === 0 ? 0 : -strokeWidth / 2,
      });
      return `M${start.x} ${start.y} L${piece.to.x} ${piece.to.y}`;
    })
    .join(" ");
}

/** A triangle that grows from its base toward the end of the route. */
function _getHead({
  piece: { from, to, length },
  base,
  reach,
  halfWidth,
}: Readonly<{
  piece: RoutePiece;
  base: RoutePoint;
  reach: number;
  halfWidth: number;
}>): string | undefined {
  if (reach <= 0) {
    return undefined;
  }
  const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  const corners = [
    { x: base.x - along.y * halfWidth, y: base.y + along.x * halfWidth },
    { x: base.x + along.x * reach, y: base.y + along.y * reach },
    { x: base.x + along.y * halfWidth, y: base.y - along.x * halfWidth },
  ];
  return `M${corners
    .map(({ x, y }) => {
      return `${x} ${y}`;
    })
    .join(" L")} Z`;
}

/**
 * Line and arrowhead of a route that has come some way toward its end. The
 * tip is `progress` of the way along the whole route, arrowhead included, so
 * the drawing is as far along as the energy it stands for. `EnergyRoute`
 * draws its bright and its quiet part from it.
 */
export function getRouteShapeFromPoints({
  points,
  strokeWidth,
  progress,
}: Readonly<{
  /** Corners of horizontal and vertical pieces, in the order of travel. */
  points: readonly RoutePoint[];
  strokeWidth: number;
  /** Share of the route behind its tip, from 0 to 1. */
  progress: number;
}>): RouteShape {
  const headLength = strokeWidth / 2 + HEAD_REACH.front;
  const pieces = _getPieces(points);
  const last = pieces[pieces.length - 1];
  const base = _getPointOnPiece({
    piece: last,
    distance: last.length - headLength,
  });
  const linePieces = _getPieces([...points.slice(0, -1), base]);
  const lineLength = _getLength(linePieces);
  const reached = progress * (lineLength + headLength);
  const drawn = Math.min(lineLength, reached);
  return {
    line: `M${[...points.slice(0, -1), base]
      .map(({ x, y }) => {
        return `${x} ${y}`;
      })
      .join(" L")}`,
    strokes: _getStrokes({ pieces: linePieces, strokeWidth }),
    lineShare: drawn / lineLength,
    drawnBoxes: _getDrawnBoxes({
      pieces: linePieces,
      drawn,
      margin: strokeWidth / 2 + STRAY,
    }),
    head: _getHead({
      piece: last,
      base,
      reach: reached - lineLength,
      halfWidth: strokeWidth / 2 + HEAD_REACH.side,
    }),
  };
}
