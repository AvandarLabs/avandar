/** One point of a drawing, in canvas units. */
export type PaintPoint = { x: number; y: number };

/** One run of a shape's edge, flattened to straight pieces. */
export type PaintOutline = {
  points: readonly PaintPoint[];
  isClosed: boolean;
};

/** The parts of a drawn shape that decide where its stroke lands. */
type StrokedLine = {
  outlines: readonly PaintOutline[];
  strokeWidth: number;
  hasRoundCap: boolean;
  hasRoundJoin: boolean;
};

/** Straight pieces per curve or circle. */
const CURVE_PIECES = 24;
const CIRCLE_PIECES = 72;
/** SVG cuts a corner off flat once its miter is this much longer. */
const MITER_LIMIT = 4;
/** Keeps rounding from deciding what is too far away to look at. */
const SLACK = 1.001;

type PointPair = { from: PaintPoint; to: PaintPoint };

function _getOffset({ from, to }: Readonly<PointPair>): PaintPoint {
  return { x: to.x - from.x, y: to.y - from.y };
}

/** How far a point lies along a direction. */
function _getHeadway({
  relative,
  direction,
}: Readonly<{ relative: PaintPoint; direction: PaintPoint }>): number {
  return relative.x * direction.x + relative.y * direction.y;
}

function _getDirection(pair: Readonly<PointPair>): PaintPoint {
  const { x, y } = _getOffset(pair);
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

function _getCurvePoints(controls: readonly PaintPoint[]): PaintPoint[] {
  return Array.from({ length: CURVE_PIECES }, (_, piece) => {
    const t = (piece + 1) / CURVE_PIECES;
    const collapse = (points: readonly PaintPoint[]): PaintPoint => {
      return points.length === 1
        ? points[0]
        : collapse(
            points.slice(1).map((point, index) => {
              return {
                x: points[index].x + (point.x - points[index].x) * t,
                y: points[index].y + (point.y - points[index].y) * t,
              };
            }),
          );
    };
    return collapse(controls);
  });
}

/** The points one path command adds after the current point. */
function _getCommandPoints({
  command,
  numbers,
  current,
}: Readonly<{
  command: string;
  numbers: readonly number[];
  current: PaintPoint;
}>): PaintPoint[] {
  const isRelative = command === command.toLowerCase();
  const base = isRelative ? current : { x: 0, y: 0 };
  const kind = command.toUpperCase();
  if (kind === "H") {
    return [{ x: base.x + numbers[0], y: current.y }];
  }
  if (kind === "V") {
    return [{ x: current.x, y: base.y + numbers[0] }];
  }
  const points = numbers.flatMap((x, index) => {
    return index % 2 === 0
      ? [{ x: base.x + x, y: base.y + numbers[index + 1] }]
      : [];
  });
  return kind === "C" || kind === "Q"
    ? _getCurvePoints([current, ...points])
    : points;
}

function _getPathOutlines(pathData: string): PaintOutline[] {
  return [...pathData.matchAll(/([a-z])([^a-z]*)/giu)].reduce<PaintOutline[]>(
    (outlines, [, command, rest]) => {
      const numbers = (rest.match(/-?[\d.]+(?:e-?\d+)?/gu) ?? []).map(Number);
      const last = outlines.at(-1);
      const current = last?.points.at(-1) ?? { x: 0, y: 0 };
      if (command.toUpperCase() === "Z" && last) {
        return [...outlines.slice(0, -1), { ...last, isClosed: true }];
      }
      const points = _getCommandPoints({ command, numbers, current });
      return command.toUpperCase() === "M" || !last
        ? [...outlines, { points, isClosed: false }]
        : [
            ...outlines.slice(0, -1),
            { ...last, points: [...last.points, ...points] },
          ];
    },
    [],
  );
}

function _getCircleOutline(attribute: (name: string) => number): PaintOutline {
  const points = Array.from({ length: CIRCLE_PIECES }, (_, piece) => {
    const angle = (piece / CIRCLE_PIECES) * 2 * Math.PI;
    return {
      x: attribute("cx") + Math.cos(angle) * attribute("r"),
      y: attribute("cy") + Math.sin(angle) * attribute("r"),
    };
  });
  return { points, isClosed: true };
}

function _getRectOutline(attribute: (name: string) => number): PaintOutline {
  const [left, top] = [attribute("x"), attribute("y")];
  const [right, bottom] = [
    left + attribute("width"),
    top + attribute("height"),
  ];
  return {
    points: [
      { x: left, y: top },
      { x: right, y: top },
      { x: right, y: bottom },
      { x: left, y: bottom },
    ],
    isClosed: true,
  };
}

/** The edges of one circle, rect or path. A rect's corners stay square. */
export function getOutlinesFromElement({
  element,
  offset,
}: Readonly<{ element: Element; offset: PaintPoint }>): PaintOutline[] {
  const attribute = (name: string): number => {
    return Number(element.getAttribute(name) ?? 0);
  };
  const tag = element.tagName.toLowerCase();
  const outlines =
    tag === "path"
      ? _getPathOutlines(element.getAttribute("d") ?? "")
      : [
          tag === "circle"
            ? _getCircleOutline(attribute)
            : _getRectOutline(attribute),
        ];
  return outlines.map(({ points, isClosed }) => {
    return {
      isClosed,
      points: points.map(({ x, y }) => {
        return { x: x + offset.x, y: y + offset.y };
      }),
    };
  });
}

/** Whether a fill covers a point, by the nonzero rule. */
export function isInsideOutlines({
  outlines,
  point,
}: Readonly<{
  outlines: readonly PaintOutline[];
  point: PaintPoint;
}>): boolean {
  const winding = outlines.reduce((total, { points }) => {
    return points.reduce((count, start, index) => {
      const end = points[(index + 1) % points.length];
      const isRising = start.y <= point.y && end.y > point.y;
      const isFalling = start.y > point.y && end.y <= point.y;
      if (!isRising && !isFalling) {
        return count;
      }
      const crossing =
        start.x + ((point.y - start.y) / (end.y - start.y)) * (end.x - start.x);
      return crossing > point.x ? count + (isRising ? 1 : -1) : count;
    }, total);
  }, 0);
  return winding !== 0;
}

/** Whether a corner's miter, the tip past half a stroke, covers a point. */
function _isInMiter({
  corner: [before, corner, after],
  half,
  point,
}: Readonly<{
  corner: readonly [PaintPoint, PaintPoint, PaintPoint];
  half: number;
  point: PaintPoint;
}>): boolean {
  const relative = _getOffset({ from: corner, to: point });
  // Most points are farther away than any tip reaches.
  if (Math.hypot(relative.x, relative.y) > half * MITER_LIMIT * SLACK) {
    return false;
  }
  const [into, out] = [
    _getDirection({ from: before, to: corner }),
    _getDirection({ from: corner, to: after }),
  ];
  // How far the tip reaches is 1 over this cosine, in half strokes.
  if (
    Math.sqrt((1 + _getHeadway({ relative: into, direction: out })) / 2) <
    1 / MITER_LIMIT
  ) {
    return false;
  }
  const isPastEnds =
    _getHeadway({ relative, direction: into }) >= 0 &&
    _getHeadway({ relative, direction: out }) <= 0;
  const normals = [into, out].map((direction) => {
    return Math.abs(relative.x * direction.y - relative.y * direction.x);
  });
  return isPastEnds && Math.max(...normals) <= half;
}

function _isOnPiece({
  start,
  end,
  half,
  point,
}: Readonly<{
  start: PaintPoint;
  end: PaintPoint;
  half: number;
  point: PaintPoint;
}>): boolean {
  const reach = half * SLACK;
  // Most pieces lie far off to one side of the point.
  if (
    point.x < Math.min(start.x, end.x) - reach ||
    point.x > Math.max(start.x, end.x) + reach ||
    point.y < Math.min(start.y, end.y) - reach ||
    point.y > Math.max(start.y, end.y) + reach
  ) {
    return false;
  }
  const direction = _getDirection({ from: start, to: end });
  const relative = _getOffset({ from: start, to: point });
  const along = _getHeadway({ relative, direction });
  const across = relative.x * direction.y - relative.y * direction.x;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  return along >= 0 && along <= length && Math.abs(across) <= half;
}

/** Whether a stroke covers a point, its width, corners and caps included. */
export function isOnStroke({
  line: { outlines, strokeWidth, hasRoundCap, hasRoundJoin },
  point,
}: Readonly<{ line: StrokedLine; point: PaintPoint }>): boolean {
  const half = strokeWidth / 2;
  const isNear = (center: Readonly<PaintPoint>): boolean => {
    return Math.hypot(point.x - center.x, point.y - center.y) <= half;
  };
  return outlines.some(({ points, isClosed }) => {
    const ends = isClosed ? points : points.slice(0, -1);
    const isOnEdge = ends.some((start, index) => {
      const end = points[(index + 1) % points.length];
      return _isOnPiece({ start, end, half, point });
    });
    const lastCorner = points.length - (isClosed ? 1 : 2);
    return (
      isOnEdge ||
      (hasRoundCap && [points[0], points[points.length - 1]].some(isNear)) ||
      points.some((corner, index) => {
        if (index > lastCorner || (index === 0 && !isClosed)) {
          return false;
        }
        const before = points[(index - 1 + points.length) % points.length];
        const after = points[(index + 1) % points.length];
        return hasRoundJoin
          ? isNear(corner)
          : _isInMiter({ corner: [before, corner, after], half, point });
      })
    );
  });
}
