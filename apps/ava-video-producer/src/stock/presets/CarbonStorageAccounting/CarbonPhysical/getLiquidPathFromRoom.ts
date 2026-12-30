type Room = { x: number; y: number; width: number; height: number };

/** The points along each rounded corner. */
const CORNER_STEPS = 8;
/** Digits after the point, so that no coordinate is written as a power. */
const DIGITS = 5;

function _range({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: CORNER_STEPS + 1 }, (_, step) => {
    return from + (step / CORNER_STEPS) * (to - from);
  });
}

/**
 * The outline of a liquid that stands in a room with rounded corners, up to a
 * share of the room's height. It follows the corners, so that it needs no mask
 * to stay inside.
 */
export function getLiquidPathFromRoom({
  room: { x, y, width, height },
  radius,
  share,
}: Readonly<{ room: Room; radius: number; share: number }>): string {
  const corner = Math.min(radius, height / 2, width / 2);
  const level = share * height;
  /** How far the wall stands inside the room's edge, by height. */
  const getInset = (rise: number): number => {
    const intoCorner = corner - Math.min(rise, height - rise);
    return intoCorner <= 0
      ? 0
      : corner - Math.sqrt(Math.max(0, corner ** 2 - intoCorner ** 2));
  };
  const rises = [
    ..._range({ from: 0, to: Math.min(level, corner) }),
    ...(level > height - corner
      ? _range({ from: height - corner, to: level })
      : [level]),
  ];
  const left = rises.map((rise) => {
    return { x: x + getInset(rise), y: y + height - rise };
  });
  const right = [...left].reverse().map((point) => {
    return { ...point, x: 2 * x + width - point.x };
  });
  const corners = [...left, ...right].map((point) => {
    return `${point.x.toFixed(DIGITS)} ${point.y.toFixed(DIGITS)}`;
  });
  return `M${corners.join(" L")} Z`;
}
