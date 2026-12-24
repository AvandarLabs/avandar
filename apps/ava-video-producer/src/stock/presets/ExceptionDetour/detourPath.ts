type Point = {
  /** From the canvas's left edge. */
  x: number;
  /** From the canvas's top edge. */
  y: number;
};

/** The branch from the junction to the exception's card. */
export type DetourPath = readonly [
  start: Point,
  startControl: Point,
  endControl: Point,
  end: Point,
];

/** Where the usual route and the branch part. */
export const JUNCTION: Point = { x: 420, y: 300 };
/** The angle between the usual route and the first stretch of the branch. */
const BRANCH_ANGLE = 36;
/** How far the branch keeps to that first direction. */
const START_REACH = 110;
/** How far before the card the branch has turned level. */
const END_REACH = 130;
/** Stretches the length of the branch is added up from. */
const NUM_STRETCHES = 200;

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

/** The branch as one curve that ends level at a point of the card. */
export function getDetourPath(end: Readonly<Point>): DetourPath {
  const angle = (BRANCH_ANGLE * Math.PI) / 180;
  const side = Math.sign(end.y - JUNCTION.y);
  return [
    JUNCTION,
    {
      x: JUNCTION.x + START_REACH * Math.cos(angle),
      y: JUNCTION.y + side * START_REACH * Math.sin(angle),
    },
    { x: end.x - END_REACH, y: end.y },
    end,
  ];
}

/** The direction the branch leaves the junction in, in degrees. */
export function getBranchAngle([start, startControl]: DetourPath): number {
  return (
    (Math.atan2(startControl.y - start.y, startControl.x - start.x) * 180) /
    Math.PI
  );
}

/** The part of a curve before a parameter, as a curve of its own. */
function _getCurveUntil({
  path: [start, startControl, endControl, end],
  parameter: share,
}: Readonly<{ path: DetourPath; parameter: number }>): DetourPath {
  const first = _mix({ from: start, to: startControl, share });
  const middle = _mix({ from: startControl, to: endControl, share });
  const last = _mix({ from: endControl, to: end, share });
  const second = _mix({ from: first, to: middle, share });
  const third = _mix({ from: middle, to: last, share });
  return [start, first, second, _mix({ from: second, to: third, share })];
}

/** The length of a curve up to the end of each stretch. */
function _getLengthsFromPath(path: DetourPath): number[] {
  const points = Array.from({ length: NUM_STRETCHES + 1 }, (_, index) => {
    return _getCurveUntil({ path, parameter: index / NUM_STRETCHES })[3];
  });
  return points.reduce<number[]>((sums, point, index) => {
    const before = points[Math.max(0, index - 1)];
    const length = Math.hypot(point.x - before.x, point.y - before.y);
    return [...sums, (sums[index - 1] ?? 0) + length];
  }, []);
}

/** The curve parameter at a share of the curve's length. */
function _getParameterFromLength({
  path,
  share,
}: Readonly<{ path: DetourPath; share: number }>): number {
  const lengths = _getLengthsFromPath(path);
  const target = share * lengths[NUM_STRETCHES];
  const stretchEnd = Math.max(
    1,
    lengths.findIndex((length) => {
      return length >= target;
    }),
  );
  const stretch = lengths[stretchEnd] - lengths[stretchEnd - 1];
  return (
    (stretchEnd - 1 + (target - lengths[stretchEnd - 1]) / stretch) /
    NUM_STRETCHES
  );
}

/** The share of the branch's length that ends some way before its end. */
export function getShareBeforeEnd(path: DetourPath, distance: number): number {
  return 1 - distance / _getLengthsFromPath(path)[NUM_STRETCHES];
}

/**
 * The branch up to a share of its length. Its last point is where the case
 * is, so the drawn trace and the case can never part.
 */
export function getTravelledPath(path: DetourPath, share: number): DetourPath {
  if (share >= 1) {
    return path;
  }
  return _getCurveUntil({
    path,
    parameter: _getParameterFromLength({ path, share }),
  });
}

/** The branch as the data of an SVG path. */
export function getPathData([
  start,
  startControl,
  endControl,
  end,
]: DetourPath): string {
  const curve = [startControl, endControl, end]
    .map(({ x, y }) => {
      return `${x} ${y}`;
    })
    .join(" ");
  return `M${start.x} ${start.y} C${curve}`;
}
