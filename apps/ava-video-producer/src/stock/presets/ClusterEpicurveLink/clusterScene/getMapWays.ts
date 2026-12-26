import { CHART, MAP } from "../clusterPlaces.constants";
import {
  getDistanceToSegment,
  getPointDistance,
  getSegmentsFromPoints,
} from "./segmentDistanceHelpers";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { PinPlace } from "./pinPlaceHelpers";

/** From a line to the middle of any other pin. */
const PIN_ROOM = 13;
/** From a line to the dot on the place of a pin that had to move. */
const DOT_ROOM = 6;
/** Where a line may reach the strip between the map and the chart. */
const GUTTER_STOPS = Array.from({ length: 36 }, (_, step) => {
  return MAP.y + 6 + step * 6;
});
/** The right edge of the map, near which the name of the first day begins. */
const MAP_RIGHT = MAP.x + MAP.width;
/** How far a line goes out of the way of another pin. */
const DETOUR = 32;
const DETOUR_TURNS = Array.from({ length: 12 }, (_, step) => {
  return (step * Math.PI) / 6;
});

type Way = readonly Point[];
/** What a line keeps clear of, and by how much. */
type Obstacle = Point & { room: number };

/** Whether a line from a pin leaves all other pins free, and its own one. */
function _isClear({
  way,
  others,
}: Readonly<{ way: Way; others: readonly Obstacle[] }>): boolean {
  const segments = getSegmentsFromPoints(way);
  const own = { ...way[0], room: PIN_ROOM };
  return segments.every((segment, index) => {
    const obstacles = index === 0 ? others : [own, ...others];
    return obstacles.every((point) => {
      return getDistanceToSegment({ point, segment }) >= point.room;
    });
  });
}

/** The pins of all other cases, and the dots on other places than its own. */
function _getObstacles({
  pins,
  index,
}: Readonly<{ pins: readonly PinPlace[]; index: number }>): Obstacle[] {
  const own = pins[index];
  return pins.flatMap(({ place, pin, isTied }, otherIndex) => {
    const isApart = getPointDistance(place, own.place) >= DOT_ROOM;
    return otherIndex === index
      ? []
      : [
          { ...pin, room: PIN_ROOM },
          ...(isTied && isApart ? [{ ...place, room: DOT_ROOM }] : []),
        ];
  });
}

/** Whether a line leaves the map above the names of the days. */
function _isAboveNames(way: Way): boolean {
  return getSegmentsFromPoints(way).every(([from, to]) => {
    const share = Math.max(0, (MAP_RIGHT - from.x) / (to.x - from.x));
    const y = from.y + share * (to.y - from.y);
    return to.x <= MAP_RIGHT || Math.max(y, to.y) <= CHART.baseline;
  });
}

/** Corners around a pin, from where a line may go on. */
function _getCorners({
  pin,
  gutter,
}: Readonly<{ pin: Point; gutter: number }>): Point[] {
  return DETOUR_TURNS.map((turn) => {
    return {
      x: pin.x + DETOUR * Math.cos(turn),
      y: pin.y + DETOUR * Math.sin(turn),
    };
  }).filter(({ x, y }) => {
    return (
      x > MAP.x + PIN_ROOM && x < gutter && y > MAP.y && y < MAP.y + MAP.height
    );
  });
}

/**
 * From a pin to the strip beside the map: straight if any such line leaves all
 * other pins free, and else around them with one corner.
 */
export function getMapWays({
  pins,
  index,
  gutter,
}: Readonly<{
  pins: readonly PinPlace[];
  index: number;
  /** Where the strip is. */
  gutter: number;
}>): Point[][] {
  const { pin } = pins[index];
  const others = _getObstacles({ pins, index });
  const stops = [pin.y, ...GUTTER_STOPS].map((y) => {
    return { x: gutter, y };
  });
  const isClear = (way: Way): boolean => {
    return _isAboveNames(way) && _isClear({ way, others });
  };
  const straight = stops
    .map((stop) => {
      return [pin, stop];
    })
    .filter(isClear);
  return straight.length > 0
    ? straight
    : _getCorners({ pin, gutter })
        .flatMap((corner) => {
          return stops.map((stop) => {
            return [pin, corner, stop];
          });
        })
        .filter(isClear);
}
