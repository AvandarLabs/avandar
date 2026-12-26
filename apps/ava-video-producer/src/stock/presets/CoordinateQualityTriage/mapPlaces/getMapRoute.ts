import { GUTTER, KEY, MAP, ROWS } from "../triagePlaces.constants";
import { getGapToLine } from "./lineGapHelpers";
import type { Line, Point } from "./mapPlaces.types";

/** The heights a key may cross the map at. */
const CROSSING = { inset: 10, step: 5 } as const;
/** The least from the middle of a key on its way to a key or a point. */
const GAPS = { key: KEY.pitch, point: 15.5 } as const;

type GetMapRouteOptions = {
  /** The row's place in the input. */
  row: number;
  seat: Point;
  /** What lies on the map by the time the key comes. */
  landed: { keys: readonly Point[]; points: readonly Point[] };
};

/** From a row to a seat, across the map at a height of its own. */
function _getRoute({
  row,
  seat,
  crossingY,
}: Readonly<{ row: number; seat: Point; crossingY: number }>): Line {
  const y = ROWS.y + row * ROWS.pitch;
  return [
    { x: KEY.x, y },
    { x: GUTTER.keys, y },
    { x: GUTTER.keys, y: crossingY },
    { x: seat.x, y: crossingY },
    seat,
  ];
}

/** The room a route leaves at its tightest spot. Less than 0 is too little. */
function _getRoom({
  route,
  landed: { keys, points },
}: Readonly<{ route: Line; landed: GetMapRouteOptions["landed"] }>): number {
  return Math.min(
    Infinity,
    ...keys.map((key) => {
      return getGapToLine({ point: key, line: route }) - GAPS.key;
    }),
    ...points.map((point) => {
      return getGapToLine({ point, line: route }) - GAPS.point;
    }),
  );
}

/** The heights to cross the map at, the closest ones to a height first. */
function _getCrossings(y: number): number[] {
  const top = MAP.y + CROSSING.inset;
  const numHeights =
    Math.floor((MAP.height - 2 * CROSSING.inset) / CROSSING.step) + 1;
  const heights = Array.from({ length: numHeights }, (_, index) => {
    return top + index * CROSSING.step;
  }).sort((one, other) => {
    return Math.abs(one - y) - Math.abs(other - y);
  });
  return [y, ...heights];
}

/** A way to a seat that is clear of everything there already, if one is. */
export function findClearRoute({
  row,
  seat,
  landed,
}: Readonly<GetMapRouteOptions>): Line | undefined {
  const crossingY = _getCrossings(seat.y).find((y) => {
    const route = _getRoute({ row, seat, crossingY: y });
    return _getRoom({ route, landed }) >= 0;
  });
  return crossingY === undefined
    ? undefined
    : _getRoute({ row, seat, crossingY });
}

/**
 * The way of a key from its row to its seat on the map, clear of everything
 * that is there already. It crosses the map as close to the seat's own height
 * as that allows. Where no way is clear, it takes the widest one.
 */
export function getMapRoute({
  row,
  seat,
  landed,
}: Readonly<GetMapRouteOptions>): Line {
  const getWidest = (): Line => {
    return _getCrossings(seat.y)
      .map((crossingY) => {
        const route = _getRoute({ row, seat, crossingY });
        return { route, room: _getRoom({ route, landed }) };
      })
      .reduce((best, option) => {
        return option.room > best.room ? option : best;
      }).route;
  };
  return findClearRoute({ row, seat, landed }) ?? getWidest();
}
