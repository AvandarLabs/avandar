import { KEY, MAP } from "../triagePlaces.constants";
import { findClearRoute } from "./getMapRoute";
import { getGapToLine } from "./lineGaps";
import type { Line, PlaceOnMap, Point } from "./mapPlaces.types";

/** From the edge of the map to the middle of the outermost key. */
const INSET = 12;
/** How far keys may be moved in search of room, and in what steps. */
const SEARCH = { numAcross: 30, across: 11, numDown: 18, down: 11 } as const;
/** From a point to the middle of the key over or under it. */
const NEXT_TO_POINT = 16;
/** The least from the middle of a key to a point, and to a leader. */
const GAPS = { point: 15.5, leader: 14 } as const;

type Search = { places: readonly PlaceOnMap[]; leaders: readonly Line[] };

function _getDistance([one, other]: readonly [Point, Point]): number {
  return Math.hypot(one.x - other.x, one.y - other.y);
}

/** The key of a row of keys that is closest to a point. */
export function getClosestSeat({
  point,
  seats,
}: Readonly<{ point: Point; seats: readonly Point[] }>): Point {
  return seats.reduce((closest, seat) => {
    return _getDistance([seat, point]) < _getDistance([closest, point])
      ? seat
      : closest;
  });
}

/** Every number from minus this one to it, the smallest steps first. */
function _getSteps(most: number): number[] {
  const steps = Array.from({ length: most }, (_, index) => {
    return [-index - 1, index + 1];
  });
  return [0, ...steps.flat()];
}

/** Rows of keys around a place inside the map, the closest ones first. */
function _getOptions({ point, rows }: PlaceOnMap): Point[][] {
  const left = MAP.x + INSET;
  const mostLeft = MAP.x + MAP.width - INSET - (rows.length - 1) * KEY.pitch;
  const ys = Array.from({ length: SEARCH.numDown }, (_, step) => {
    const away = NEXT_TO_POINT + step * SEARCH.down;
    return [point.y - away, point.y + away];
  })
    .flat()
    .filter((y) => {
      return y >= MAP.y + INSET && y <= MAP.y + MAP.height - INSET;
    });
  return _getSteps(SEARCH.numAcross)
    .flatMap((step) => {
      const wanted = point.x + step * SEARCH.across;
      const x = Math.min(mostLeft, Math.max(left, wanted));
      return ys.map((y) => {
        return rows.map((_row, index) => {
          return { x: x + index * KEY.pitch, y };
        });
      });
    })
    .map((seats) => {
      const closest = getClosestSeat({ point, seats });
      return { seats, distance: _getDistance([closest, point]) };
    })
    .sort((one, other) => {
      return one.distance - other.distance;
    })
    .map(({ seats }) => {
      return seats;
    });
}

function _isFree({
  seats,
  taken,
  search: { places, leaders },
}: Readonly<{
  seats: readonly Point[];
  taken: readonly Point[];
  search: Search;
}>): boolean {
  return seats.every((seat) => {
    return (
      places.every(({ point }) => {
        return _getDistance([seat, point]) >= GAPS.point;
      }) &&
      taken.every((other) => {
        return _getDistance([seat, other]) >= KEY.pitch;
      }) &&
      leaders.every((leader) => {
        return getGapToLine({ point: seat, line: leader }) >= GAPS.leader;
      })
    );
  });
}

/** A key that has its seat. */
type Seated = { row: number; seat: Point; point: Point };

/** Whether every key can get to its seat past the ones that land before it. */
function _canAllArrive(seated: readonly Seated[]): boolean {
  return seated.every(({ row, seat }) => {
    const earlier = seated.filter((other) => {
      return other.row < row;
    });
    const keys = earlier.map((other) => {
      return other.seat;
    });
    const points = earlier.map(({ point }) => {
      return point;
    });
    return (
      findClearRoute({ row, seat, landed: { keys, points } }) !== undefined
    );
  });
}

/**
 * The middles of the keys beside each point, for every row of the place. The
 * keys of one place stand in one line, as close to their point as others
 * leave room for. They cover no point and no leader, and shut off no seat
 * from a key that comes later.
 */
export function getMapSeats(search: Readonly<Search>): Point[][] {
  const seated = search.places.reduce<Seated[]>((placed, place) => {
    const taken = placed.map(({ seat }) => {
      return seat;
    });
    const getSeated = (seats: readonly Point[]): Seated[] => {
      return seats.map((seat, index) => {
        return { row: place.rows[index], seat, point: place.point };
      });
    };
    const options = _getOptions(place);
    const free = options.filter((seats) => {
      return _isFree({ seats, taken, search });
    });
    const reachable = free.find((seats) => {
      return _canAllArrive([...placed, ...getSeated(seats)]);
    });
    return [...placed, ...getSeated(reachable ?? free[0] ?? options[0])];
  }, []);
  return search.places.map(({ rows }) => {
    return rows.map((row) => {
      return seated.find((key) => {
        return key.row === row;
      })!.seat;
    });
  });
}
