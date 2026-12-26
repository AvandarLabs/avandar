import type { ConvoyPoint } from "../convoyPathHelpers";

/** An area of the map that something takes up. */
export type Area = { left: number; top: number; right: number; bottom: number };

const CLEARANCE = 4;
/** Half a road, half a line and what a hand-drawn one strays, at most. */
const ROAD_REACH = 5.5;
/** The free part of the stage, between the legend and the captions. */
const MAP = { left: 8, top: 150, right: 952, bottom: 488 };

/** The area of a mark that stands at a place. */
export function getAreaAt({
  place: { x, y },
  area: { left, top, right, bottom },
}: Readonly<{ place: ConvoyPoint; area: Area }>): Area {
  return { left: x + left, top: y + top, right: x + right, bottom: y + bottom };
}

function _isApart({
  first,
  second,
}: Readonly<{ first: Area; second: Area }>): boolean {
  return (
    first.left - second.right >= CLEARANCE ||
    second.left - first.right >= CLEARANCE ||
    first.top - second.bottom >= CLEARANCE ||
    second.top - first.bottom >= CLEARANCE
  );
}

/** Whether a straight road stays out of an area. */
export function isOffRoad({
  area,
  start,
  end,
}: Readonly<{ area: Area; start: ConvoyPoint; end: ConvoyPoint }>): boolean {
  const reach = CLEARANCE + ROAD_REACH;
  // The part of the road, from 0 to 1, that is inside on both axes.
  const [from, to] = (
    [
      [start.x, end.x, area.left - reach, area.right + reach],
      [start.y, end.y, area.top - reach, area.bottom + reach],
    ] as const
  ).reduce<readonly [number, number]>(
    ([first, last], [begin, finish, low, high]) => {
      const length = finish - begin;
      if (length === 0) {
        return begin > low && begin < high ? [first, last] : [1, 0];
      }
      const ends = [(low - begin) / length, (high - begin) / length];
      return [
        Math.max(first, Math.min(...ends)),
        Math.min(last, Math.max(...ends)),
      ];
    },
    [0, 1],
  );
  return from >= to && !(from === to && from > 0 && from < 1);
}

type FindSpotOptions = {
  spots: readonly ConvoyPoint[];
  place: ConvoyPoint;
  /** What has to have room, around a spot. */
  area: Area;
  taken: readonly Area[];
  isOffRoads: (area: Area) => boolean;
};

/**
 * The first spot with room for an area, if there is one. Read by
 * `getLandmarkPlaces` and `getClosurePlace`.
 */
export function findSpot({
  spots,
  place,
  area,
  taken,
  isOffRoads,
}: Readonly<FindSpotOptions>): ConvoyPoint | undefined {
  return spots
    .map(({ x, y }) => {
      return { x: place.x + x, y: place.y + y };
    })
    .find((spot) => {
      const candidate = getAreaAt({ place: spot, area });
      return (
        candidate.left >= MAP.left &&
        candidate.right <= MAP.right &&
        candidate.top >= MAP.top &&
        candidate.bottom <= MAP.bottom &&
        isOffRoads(candidate) &&
        taken.every((other) => {
          return _isApart({ first: candidate, second: other });
        })
      );
    });
}
