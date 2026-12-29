import type { Input } from "./MobileClinicRelocation.schema";

type Point = { x: number; y: number };

/** Where the name of a site stands. */
export type NamePlace = {
  /** Whether it stands over its pin, or else under it. */
  isAbove: boolean;
  /** The last baseline of a name over its pin, the first of one under it. */
  baseline: number;
  /** The column it stays in. */
  left: number;
  right: number;
  maxLines: number;
  /** Where the room under the map's names ends. */
  foot: number;
};

/** A site's pin on the map, and the place of its name. */
export type SitePlace = Point & { name: NamePlace };

/** The part of the picture that names may stand in. */
const MAP = { left: 50, right: 480, foot: 348 };
/** From a pin to the nearest baseline of a name, past the clinic on it. */
const NAME = { rise: 55, drop: 47 };

/** Sites no further apart in height than this are level. */
const MOST_CLIMB = 10;
/** Under pins that are lower than this there is no room for two lines. */
const LOWEST_FOR_TWO_LINES = 282;
/** Half of the free space between two names that stand side by side. */
const HALF_GAP = 5;
/** Two lines of any name fit a column that ends or starts in here. */
const SPLIT = { least: 222, most: 308 };

/**
 * On a level road a name over one pin and one under the other would be as far
 * from either. So both stand on the same side, each in a column of its own.
 * Letters that a theme sets apart may take a third line.
 */
function _getLevelNames([first, second]: readonly [Point, Point]): [
  NamePlace,
  NamePlace,
] {
  const lowest = Math.max(first.y, second.y);
  const isAbove = lowest > LOWEST_FOR_TWO_LINES;
  const baseline = isAbove
    ? Math.min(first.y, second.y) - NAME.rise
    : lowest + NAME.drop;
  const middle = (first.x + second.x) / 2;
  const split = Math.min(SPLIT.most, Math.max(SPLIT.least, middle));
  const shared = { isAbove, baseline, maxLines: 3, foot: MAP.foot };
  const left = { ...shared, left: MAP.left, right: split - HALF_GAP };
  const right = { ...shared, left: split + HALF_GAP, right: MAP.right };
  return first.x < second.x ? [left, right] : [right, left];
}

/**
 * The road leaves the upper site downward and reaches the lower one from
 * above, so the far side of each pin is always clear.
 */
function _getFarName({
  own,
  other,
}: Readonly<{ own: Point; other: Point }>): NamePlace {
  const isAbove = own.y < other.y;
  const baseline = isAbove ? own.y - NAME.rise : own.y + NAME.drop;
  return { ...MAP, isAbove, baseline, maxLines: 1 };
}

/** Where both sites stand on the map, and where their names do. */
export function getSitePlacesFromSites(
  sites: Readonly<Input["sites"]>,
): [SitePlace, SitePlace] {
  const [first, second] = sites.map(({ x, y }) => {
    return { x: 70 + x * 430, y: 125 + y * 200 };
  });
  const isLevel = Math.abs(first.y - second.y) <= MOST_CLIMB;
  const names = isLevel
    ? _getLevelNames([first, second])
    : [
        _getFarName({ own: first, other: second }),
        _getFarName({ own: second, other: first }),
      ];
  return [
    { ...first, name: names[0] },
    { ...second, name: names[1] },
  ];
}
