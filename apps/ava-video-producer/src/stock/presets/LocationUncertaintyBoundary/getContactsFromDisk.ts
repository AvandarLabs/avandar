type Position = readonly [number, number];
type Disk = { center: Position; radius: number };
/** A stretch of a border. Its ends are the same where a circle touches it. */
type Contact = { from: Position; to: Position };

/** Below this, a border that a circle touches is missed by rounding alone. */
const ROUNDING = 1e-12;

function _getContactFromEdge({
  center,
  radius,
  first,
  second,
}: Readonly<Disk & { first: Position; second: Position }>): Contact[] {
  const [across, down] = [second[0] - first[0], second[1] - first[1]];
  const length = Math.hypot(across, down);
  const direction: Position = [across / length, down / length];
  const [toX, toY] = [center[0] - first[0], center[1] - first[1]];
  const foot = toX * direction[0] + toY * direction[1];
  const distance = toX * direction[1] - toY * direction[0];
  const squared = radius ** 2 - distance ** 2;
  const half = Math.sqrt(Math.max(0, squared));
  const start = Math.max(0, foot - half);
  const end = Math.min(length, foot + half);
  const getPosition = (along: number): Position => {
    return [first[0] + direction[0] * along, first[1] + direction[1] * along];
  };
  return squared < -ROUNDING || start > end
    ? []
    : [{ from: getPosition(start), to: getPosition(end) }];
}

function _getKeyFromContact({ from, to }: Contact): string {
  return [from, to]
    .map(([x, y]) => {
      return `${x.toFixed(6)} ${y.toFixed(6)}`;
    })
    .sort()
    .join();
}

/**
 * The parts of the district borders that a circle covers or touches: a
 * stretch, a single point, several of them, or none. A border that two
 * districts share is listed once.
 */
export function getContactsFromDisk({
  polygons,
  ...disk
}: Readonly<
  Disk & { polygons: ReadonlyArray<readonly Position[]> }
>): Contact[] {
  if (disk.radius === 0) {
    return [];
  }
  const contacts = polygons.flatMap((polygon) => {
    return polygon.flatMap((first, index) => {
      const second = polygon[(index + 1) % polygon.length];
      return _getContactFromEdge({ ...disk, first, second });
    });
  });
  const keys = contacts.map(_getKeyFromContact);
  return contacts.filter((_contact, index) => {
    return keys.indexOf(keys[index]) === index;
  });
}
