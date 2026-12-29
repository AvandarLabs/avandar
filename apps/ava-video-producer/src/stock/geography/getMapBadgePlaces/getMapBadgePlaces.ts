import { propEq } from "@avandar/utils";
import { cacheByContent } from "../../caching/cacheByContent/cacheByContent";

type Point = { x: number; y: number };
type Box = Point & { width: number; height: number };
type Segment = readonly [Point, Point];

/** The line from a place on the map to the badge that belongs to it. */
export type MapBadgeLeader = {
  /** The place on the map. */
  from: Point;
  /** The middle of the closest badge of the records there. */
  to: Point;
  /** Whether the badge had no room on its own side of every border. */
  crossesBorder: boolean;
};

/** Where the badges of all records stand. */
export type MapBadgePlaces = {
  /** The middle of every record's badge, in the order of the records. */
  badges: Point[];
  /** One line for every place with records, however many there are. */
  leaders: MapBadgeLeader[];
};

type Obstacles = {
  points: readonly Point[];
  pointRadius: number;
  boxes: readonly Box[];
  lines: readonly Segment[];
  borders: readonly Segment[];
};

/** What is kept free between a badge and anything else. */
const GAP = 3;
/** From one distance that is tried to the next. */
const STEP = 3;
/** Above right first, then around in small turns to both sides. */
const NUM_DIRECTIONS = 32;
const DIRECTIONS = Array.from({ length: NUM_DIRECTIONS }, (_, index) => {
  const turn = index % 2 ? (index + 1) / 2 : -index / 2;
  const angle = -Math.PI / 4 + (turn * 2 * Math.PI) / NUM_DIRECTIONS;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

/** The side of a line that a point lies on, or 0 on the line. */
function _getSide({
  line: [start, end],
  point: { x, y },
}: Readonly<{ line: Segment; point: Point }>): number {
  return Math.sign(
    (end.x - start.x) * (y - start.y) - (end.y - start.y) * (x - start.x),
  );
}

/**
 * Whether two straight lines meet, a mere touch included. Lines that lie on
 * one straight line count as meeting too, however far apart they are.
 */
function _isCrossing(lines: readonly [Segment, Segment]): boolean {
  return lines.every((line, index) => {
    const [first, last] = lines[1 - index].map((point) => {
      return _getSide({ line, point });
    });
    return first * last <= 0;
  });
}

function _getGrownBox({
  box: { x, y, width, height },
  by,
}: Readonly<{ box: Box; by: number }>): Box {
  return {
    x: x - by,
    y: y - by,
    width: width + 2 * by,
    height: height + 2 * by,
  };
}

function _isInBox({
  box: { x, y, width, height },
  point,
}: Readonly<{ box: Box; point: Point }>): boolean {
  return (
    point.x > x && point.x < x + width && point.y > y && point.y < y + height
  );
}

/** Whether a straight line runs through a box or ends in it. */
function _isStriking({
  line,
  box,
}: Readonly<{ line: Segment; box: Box }>): boolean {
  const { x, y, width, height } = box;
  const corners = [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
  return (
    line.some((point) => {
      return _isInBox({ box, point });
    }) ||
    corners.some((corner, index) => {
      return _isCrossing([line, [corner, corners[(index + 1) % 4]]]);
    })
  );
}

function _isApart([one, other]: readonly [Box, Box]): boolean {
  return (
    one.x + one.width <= other.x ||
    other.x + other.width <= one.x ||
    one.y + one.height <= other.y ||
    other.y + other.height <= one.y
  );
}

/** Whether a group of badges covers no point, no badge and no line. */
function _isFree({
  box,
  obstacles: { points, pointRadius, boxes, lines },
}: Readonly<{ box: Box; obstacles: Obstacles }>): boolean {
  const [aroundPoints, aroundBadges] = [pointRadius + GAP, GAP].map((by) => {
    return _getGrownBox({ box, by });
  });
  return (
    !points.some((point) => {
      return _isInBox({ box: aroundPoints, point });
    }) &&
    boxes.every((other) => {
      return _isApart([aroundBadges, other]);
    }) &&
    !lines.some((line) => {
      return _isStriking({ line, box: aroundBadges });
    })
  );
}

/** The middle of every badge of a group, in rows from the upper left. */
function _getBadgesInBox({
  box: { x, y },
  numBadges,
  pitch,
}: Readonly<{ box: Box; numBadges: number; pitch: number }>): Point[] {
  const numColumns = Math.ceil(Math.sqrt(numBadges));
  return Array.from({ length: numBadges }, (_, index) => {
    return {
      x: x + ((index % numColumns) + 0.5) * pitch,
      y: y + (Math.floor(index / numColumns) + 0.5) * pitch,
    };
  });
}

function _getClosest({
  point,
  others,
}: Readonly<{ point: Point; others: readonly Point[] }>): Point {
  const getDistance = (other: Point): number => {
    return Math.hypot(other.x - point.x, other.y - point.y);
  };
  return others.reduce((closest, other) => {
    return getDistance(other) < getDistance(closest) ? other : closest;
  });
}

/** Every box of one size around a point that lies in the area, close first. */
function _getBoxesAround({
  point,
  size: { width, height },
  area,
}: Readonly<{
  point: Point;
  size: Pick<Box, "width" | "height">;
  area: Box;
}>): Box[] {
  const numSteps = Math.ceil(Math.hypot(area.width, area.height) / STEP);
  return Array.from({ length: numSteps }, (_, step) => {
    return DIRECTIONS.map((direction) => {
      const reach = GAP + step * STEP;
      return {
        x: point.x + direction.x * (reach + width / 2) - width / 2,
        y: point.y + direction.y * (reach + height / 2) - height / 2,
        width,
        height,
      };
    });
  })
    .flat()
    .filter(({ x, y }) => {
      return (
        x >= area.x &&
        y >= area.y &&
        x + width <= area.x + area.width &&
        y + height <= area.y + area.height
      );
    });
}

/** Whether a line to a badge covers no other point and no other badge. */
function _isLineFree({
  leader: { from, to },
  obstacles: { boxes, points, pointRadius },
}: Readonly<{ leader: MapBadgeLeader; obstacles: Obstacles }>): boolean {
  const line: Segment = [from, to];
  return (
    !boxes.some((box) => {
      return _isStriking({ line, box: _getGrownBox({ box, by: GAP }) });
    }) &&
    points.every((other) => {
      const around = _getGrownBox({
        box: { ...other, width: 0, height: 0 },
        by: pointRadius + 1,
      });
      const isOwn = other.x === from.x && other.y === from.y;
      return isOwn || !_isStriking({ line, box: around });
    })
  );
}

type BadgeGroup = { box: Box; badges: Point[]; leader: MapBadgeLeader };
type BadgeGroupOptions = {
  point: Point;
  numBadges: number;
  pitch: number;
  area: Box;
  obstacles: Obstacles;
};

/**
 * Finds the place for the badges of one point that is closest to it: on its
 * own side of every border if there is one, else wherever they cover nothing.
 */
function _getBadgeGroup({
  point,
  numBadges,
  pitch,
  area,
  obstacles,
}: Readonly<BadgeGroupOptions>): BadgeGroup {
  const numColumns = Math.ceil(Math.sqrt(numBadges));
  const size = {
    width: numColumns * pitch,
    height: Math.ceil(numBadges / numColumns) * pitch,
  };
  const all = _getBoxesAround({ point, size, area });
  if (all.length === 0) {
    throw new Error("No badge fits inside the map area");
  }
  const isFree = (box: Box): boolean => {
    return _isFree({ box, obstacles });
  };
  const getGroup = (box: Box): BadgeGroup => {
    const badges = _getBadgesInBox({ box, numBadges, pitch });
    const to = _getClosest({ point, others: badges });
    const crossesBorder = obstacles.borders.some((border) => {
      return (
        _isCrossing([[point, to], border]) || _isStriking({ line: border, box })
      );
    });
    return { box, badges, leader: { from: point, to, crossesBorder } };
  };
  const isReachable = (box: Box): boolean => {
    return (
      isFree(box) && _isLineFree({ leader: getGroup(box).leader, obstacles })
    );
  };
  const isOnOwnSide = (box: Box): boolean => {
    return isReachable(box) && !getGroup(box).leader.crossesBorder;
  };
  return getGroup(
    all.find(isOnOwnSide) ??
      all.find(isReachable) ??
      all.find(isFree) ??
      all[0],
  );
}

function _getBordersFromAreas(
  areas: ReadonlyArray<readonly Point[]>,
): Segment[] {
  return areas.flatMap((corners) => {
    return corners.map((corner, index): Segment => {
      return [corner, corners[(index + 1) % corners.length]];
    });
  });
}

type Options = {
  /** Where every record lies. Records may share a point. */
  points: readonly Point[];
  /** The corners of every area on the map, in order. */
  borders: ReadonlyArray<readonly Point[]>;
  /** The part of the canvas that badges may stand in. */
  area: Box;
  /** The room of one badge, with its outline and any ring around it. */
  badgeRadius: number;
  /** The radius of the mark on a point. */
  pointRadius: number;
};
type PlacedGroup = BadgeGroup & {
  /** The first record on the point of the group. */
  first: number;
};

/** For every record, the first one that lies on the same point. */
function _getFirstAtPoints(points: readonly Point[]): number[] {
  return points.map(({ x, y }) => {
    return points.findIndex((other) => {
      return other.x === x && other.y === y;
    });
  });
}

/** One group of badges for every point, each beside those before it. */
function _getPlacedGroups({
  points,
  borders: areas,
  area,
  badgeRadius,
  pointRadius,
}: Readonly<Options>): readonly PlacedGroup[] {
  const borders = _getBordersFromAreas(areas);
  const firstAtPoint = _getFirstAtPoints(points);
  return [...new Set(firstAtPoint)].reduce<readonly PlacedGroup[]>(
    (placed, first) => {
      const group = _getBadgeGroup({
        point: { x: points[first].x, y: points[first].y },
        numBadges: firstAtPoint.filter((index) => {
          return index === first;
        }).length,
        pitch: 2 * badgeRadius,
        area,
        obstacles: {
          points,
          pointRadius,
          borders,
          boxes: placed.map(({ box }) => {
            return box;
          }),
          lines: placed.map(({ leader: { from, to } }): Segment => {
            return [from, to];
          }),
        },
      });
      return [...placed, { ...group, first }];
    },
    [],
  );
}

function _getMapBadgePlaces(options: Readonly<Options>): MapBadgePlaces {
  const firstAtPoint = _getFirstAtPoints(options.points);
  const groups = _getPlacedGroups(options);
  return {
    badges: firstAtPoint.map((first, index) => {
      const place = firstAtPoint.slice(0, index).filter((other) => {
        return other === first;
      }).length;
      return groups.find(propEq("first", first))!.badges[place];
    }),
    leaders: groups.map(({ leader }) => {
      return leader;
    }),
  };
}

/**
 * Finds places for round badges, such as numbers, beside points on a map that
 * must stay visible. A badge covers no point, no other badge and no other
 * line. Records on the same point stand together in rows and share one line.
 *
 * Where there is room, a badge stands on the same side of every border as its
 * point, so that it does not seem to belong to the neighboring area. A map
 * that must not have lines across its borders leaves out the lines with
 * `crossesBorder`. Records are placed in their order, so the same records
 * always get the same places. An area too small for the badges of one point
 * is an error. The places are worked out once for a whole clip.
 *
 * All lengths are canvas units.
 */
export const getMapBadgePlaces: (options: Readonly<Options>) => MapBadgePlaces =
  cacheByContent(_getMapBadgePlaces);
