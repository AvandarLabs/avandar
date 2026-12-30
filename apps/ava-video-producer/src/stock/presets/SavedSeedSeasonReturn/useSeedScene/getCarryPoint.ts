/** A place on the stage. */
export type Point = {
  /** From the left side of the stage. */
  x: number;
  /** From the top of the stage. */
  y: number;
};

type Side = {
  /** The end of the way, at the foot of this side. */
  foot: Point;
  /** 1 when the way turns to the right at the top, and -1 to the left. */
  direction: number;
  top: number;
  turn: number;
};

/** The angle of a quarter turn. */
const QUARTER = Math.PI / 2;

function _getSideLength({ foot, top, turn }: Readonly<Side>): number {
  return foot.y - top - turn + turn * QUARTER;
}

/** A point on one side: straight up from its foot, then around the turn. */
function _getSidePoint({
  foot,
  direction,
  top,
  turn,
  traveled,
}: Readonly<Side & { traveled: number }>): Point {
  const straight = foot.y - top - turn;
  if (traveled <= straight) {
    return { x: foot.x, y: foot.y - traveled };
  }
  const angle = (traveled - straight) / turn;
  return {
    x: foot.x + direction * turn * (1 - Math.cos(angle)),
    y: top + turn * (1 - Math.sin(angle)),
  };
}

type GetCarryPointOptions = {
  from: Point;
  to: Point;
  top: number;
  /** How wide the turns are, where the way across is long enough. */
  largestTurn: number;
  progress: number;
};

/**
 * A point on the way up from one place, across, and down into another. Use it
 * for seed that is lifted over a wall, and for the hand that goes back without
 * any. The way is one line with round turns, so nothing stops on it.
 */
export function getCarryPoint({
  from,
  to,
  top,
  largestTurn,
  progress,
}: Readonly<GetCarryPointOptions>): Point {
  const direction = Math.sign(to.x - from.x);
  const distance = Math.abs(to.x - from.x);
  const turn = Math.min(largestTurn, distance / 2);
  const first: Side = { foot: from, direction, top, turn };
  const last: Side = { foot: to, direction: -direction, top, turn };
  const rise = _getSideLength(first);
  const across = distance - 2 * turn;
  const length = rise + across + _getSideLength(last);
  const traveled = progress * length;
  if (traveled <= rise) {
    return _getSidePoint({ ...first, traveled });
  }
  return traveled <= rise + across
    ? { x: from.x + direction * (turn + traveled - rise), y: top }
    : _getSidePoint({ ...last, traveled: length - traveled });
}
