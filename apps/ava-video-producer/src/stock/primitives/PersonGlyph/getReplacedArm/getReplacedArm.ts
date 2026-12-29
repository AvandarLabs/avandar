type Point = { x: number; y: number };

/** The `PersonGlyph` size at which its own units are stage units. */
const GLYPH_SIZE = 48;
/** Where a standing glyph has its parts, seen from its shoulder. */
const SHOULDER: Point = { x: 0, y: 0 };
const HIP: Point = { x: 0, y: 12 };
const HEAD = { x: 0, y: -14, radius: 7 };
const HAND = { x: 10, y: 5 };
/** How far from another line an arm is seen beside it, in glyph units. */
const CLEARANCE = 4;

function _getDistanceToLine({
  point,
  line: [from, to],
}: Readonly<{ point: Point; line: readonly Point[] }>): number {
  const along = { x: to.x - from.x, y: to.y - from.y };
  const length = Math.max(Number.EPSILON, along.x ** 2 + along.y ** 2);
  const share =
    ((point.x - from.x) * along.x + (point.y - from.y) * along.y) / length;
  const nearest = Math.min(1, Math.max(0, share));
  return Math.hypot(
    point.x - from.x - nearest * along.x,
    point.y - from.y - nearest * along.y,
  );
}

/** Where a part of an arm ends, or passes the hip if that comes first. */
function _getEndAboveHip([from, to]: readonly Point[]): Point {
  const share = to.y > HIP.y ? (HIP.y - from.y) / (to.y - from.y) : 1;
  return {
    x: from.x + share * (to.x - from.x),
    y: from.y + share * (to.y - from.y),
  };
}

/** Whether an arm, given by its parts, leaves the torso and the head. */
function _isClearOfBody(parts: ReadonlyArray<readonly Point[]>): boolean {
  return parts
    .filter(([from]) => {
      return from.y <= HIP.y;
    })
    .map(_getEndAboveHip)
    .some((point) => {
      const toHead = Math.hypot(point.x - HEAD.x, point.y - HEAD.y);
      return (
        toHead - HEAD.radius >= CLEARANCE &&
        _getDistanceToLine({ point, line: [SHOULDER, HIP] }) >= CLEARANCE
      );
    });
}

/** Whether an arm and a resting arm lie on each other. */
function _isOnRestingArm({
  parts,
  restingHand,
}: Readonly<{
  parts: ReadonlyArray<readonly Point[]>;
  restingHand: Point;
}>): boolean {
  const hand = parts.at(-1)!.at(-1)!;
  return (
    _getDistanceToLine({ point: hand, line: [SHOULDER, restingHand] }) <
      CLEARANCE ||
    parts.some((line) => {
      return _getDistanceToLine({ point: restingHand, line }) < CLEARANCE;
    })
  );
}

/**
 * The resting arm to leave out of a standing `PersonGlyph` for an arm that the
 * scene paints and that swings past the body. It is the one on `side`, unless
 * the painted arm lies on the other one and so takes its place. While the
 * painted arm is on the torso or the head it does not show, and both rest.
 */
export function getReplacedArm({
  joints,
  size,
  side,
}: Readonly<{
  /** The painted arm, from the shoulder to the hand. */
  joints: readonly Point[];
  /** The size the person is drawn at. */
  size: number;
  side: "left" | "right";
}>): "left" | "right" | undefined {
  const [shoulder] = joints;
  const corners = joints.map(({ x, y }) => {
    return {
      x: ((x - shoulder.x) * GLYPH_SIZE) / size,
      y: ((y - shoulder.y) * GLYPH_SIZE) / size,
    };
  });
  const parts = corners.slice(1).map((corner, index) => {
    return [corners[index], corner];
  });
  if (!_isClearOfBody(parts)) {
    return undefined;
  }
  const otherSide = side === "left" ? "right" : "left";
  const restingHand = { x: side === "left" ? HAND.x : -HAND.x, y: HAND.y };
  return _isOnRestingArm({ parts, restingHand }) ? otherSide : side;
}
