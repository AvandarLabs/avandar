/** A place on the stage. */
export type Point = { x: number; y: number };

/** A way along straight lines with rounded corners. */
export type FundingRoute = {
  points: Point[];
  /** How far each point is from the start, along the way. */
  distances: number[];
  length: number;
};

/** Straight pieces that a rounded corner is drawn in. */
const CORNER_PIECES = 6;

function _getLength({
  from,
  to,
}: Readonly<{ from: Point; to: Point }>): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** The point a share of the way from one point to another one. */
function _mix({
  from,
  to,
  share,
}: Readonly<{ from: Point; to: Point; share: number }>): Point {
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

/** A corner cut off as far as the ways to both sides of it allow. */
function _getRoundCorner({
  before,
  corner,
  after,
  radius,
}: Readonly<{
  before: Point;
  corner: Point;
  after: Point;
  radius: number;
}>): Point[] {
  const [toBefore, toAfter] = [before, after].map((point) => {
    return _getLength({ from: corner, to: point });
  });
  const cut = Math.min(radius, toBefore / 2, toAfter / 2);
  if (cut < 0.01) {
    return [corner];
  }
  const from = _mix({ from: corner, to: before, share: cut / toBefore });
  const to = _mix({ from: corner, to: after, share: cut / toAfter });
  return Array.from({ length: CORNER_PIECES + 1 }, (_, piece) => {
    const share = piece / CORNER_PIECES;
    return _mix({
      from: _mix({ from, to: corner, share }),
      to: _mix({ from: corner, to, share }),
      share,
    });
  });
}

/**
 * The way through some points, for whatever has to go around things on the
 * stage: a credit into the pool, or a batch from there to its envelope.
 */
export function makeFundingRoute({
  through,
  radius,
}: Readonly<{ through: readonly Point[]; radius: number }>): FundingRoute {
  const stops = through.filter((point, index) => {
    return (
      index === 0 || _getLength({ from: through[index - 1], to: point }) > 0.01
    );
  });
  const points = stops.flatMap((corner, index) => {
    const [before, after] = [stops[index - 1], stops[index + 1]];
    return before && after
      ? _getRoundCorner({ before, corner, after, radius })
      : [corner];
  });
  const distances = points.reduce<number[]>((reached, point, index) => {
    const last = reached[index - 1] ?? 0;
    const step =
      index === 0 ? 0 : _getLength({ from: points[index - 1], to: point });
    reached.push(last + step);
    return reached;
  }, []);
  return { points, distances, length: distances[distances.length - 1] };
}

/** Where something is once it has come a share of its way, from 0 to 1. */
export function getPointOnRoute({
  route: { points, distances, length },
  progress,
}: Readonly<{ route: FundingRoute; progress: number }>): Point {
  const distance = progress * length;
  const indexAhead = distances.findIndex((reached) => {
    return reached >= distance;
  });
  if (progress >= 1 || indexAhead === -1) {
    return points[points.length - 1];
  }
  if (indexAhead === 0) {
    return points[0];
  }
  const indexBehind = indexAhead - 1;
  const [behind, ahead] = [distances[indexBehind], distances[indexAhead]];
  return _mix({
    from: points[indexBehind],
    to: points[indexAhead],
    share: (distance - behind) / (ahead - behind),
  });
}
