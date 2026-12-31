import { valNotEq } from "@avandar/utils";
import { AREA_LIST, AREA_MAP } from "../areaPlaces.constants";
import type { Input } from "../ProportionalSymbolArea.schema";

/** The room a text takes. */
type TextSize = { width: number; height: number };
type Point = { x: number; y: number };
type Box = Point & TextSize;
type Circle = Point & { radius: number };

/** Where one site, its unit tiles and the texts at its circle stand. */
export type AreaSitePlace = Circle & {
  /** The edge of one unit tile. */
  side: number;
  /** The upper left corner of every tile. */
  tiles: Point[];
  /** Whether its tiles stand in the list, as the map has no room for them. */
  hasTilesInList: boolean;
  /** The middle of its number. */
  tag: Point;
  /** The middle of its value, where its disc is too small for that. */
  callout: Point;
};

type SitePack = Circle & { side: number; tiles: Point[]; pack: Box };
type Obstacles = { circles: readonly Circle[]; boxes: readonly Box[] };

/** Between texts, tiles and circles, with room for the heaviest outline. */
const GAP = 6;
/**
 * How far a text may stand from its circle, in steps. They reach across the
 * whole map, so even a number shut into a corner finds a place of its own.
 */
const REACH = {
  step: 3,
  numSteps: Math.ceil((AREA_MAP.size * Math.SQRT2) / 3),
};
/** Above, right, left and below come before the directions in between. */
const QUARTERS = [-1, 0, 2, 1];
const DIRECTIONS = [0, 1, -1, 2, -2, 3, -3, 4].flatMap((sixteenth) => {
  return QUARTERS.map((quarter) => {
    const angle = ((quarter * 8 + sixteenth) * Math.PI) / 16;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  });
});

function _getBoxDistance({ box, x, y }: Readonly<{ box: Box } & Point>) {
  return Math.hypot(
    Math.max(0, box.x - x, x - box.x - box.width),
    Math.max(0, box.y - y, y - box.y - box.height),
  );
}

function _isApart([one, other]: readonly [Box, Box]): boolean {
  return (
    one.x + one.width + GAP <= other.x ||
    other.x + other.width + GAP <= one.x ||
    one.y + one.height + GAP <= other.y ||
    other.y + other.height + GAP <= one.y
  );
}

function _isInMap({ box, margin }: Readonly<{ box: Box; margin: number }>) {
  const { x, y, size } = AREA_MAP;
  return (
    box.x >= x + margin &&
    box.y >= y + margin &&
    box.x + box.width <= x + size - margin &&
    box.y + box.height <= y + size - margin
  );
}

function _isFree({
  box,
  obstacles: { circles, boxes },
}: Readonly<{ box: Box; obstacles: Obstacles }>): boolean {
  return (
    _isInMap({ box, margin: GAP }) &&
    circles.every(({ x, y, radius }) => {
      return _getBoxDistance({ box, x, y }) >= radius + GAP;
    }) &&
    boxes.every((other) => {
      return _isApart([box, other]);
    })
  );
}

/** Whether no other circle is as close to a text as its own. */
function _isAtOwnCircle({
  box,
  circle,
  circles,
}: Readonly<{
  box: Box;
  circle: Circle;
  circles: readonly Circle[];
}>): boolean {
  const getGap = ({ x, y, radius }: Circle): number => {
    return _getBoxDistance({ box, x, y }) - radius;
  };
  return circles.every((other) => {
    return other === circle || getGap(circle) < getGap(other);
  });
}

/**
 * The free place for a text that is closest to its circle, if there is one
 * where no other circle is closer.
 */
function _getTextPlace({
  circle,
  size: { width, height },
  obstacles,
}: Readonly<{
  circle: Circle;
  size: TextSize;
  obstacles: Obstacles;
}>): Box {
  const { x, y, radius } = circle;
  const all = Array.from({ length: REACH.numSteps }, (_, step) => {
    return DIRECTIONS.map((direction) => {
      const reach = radius + GAP + step * REACH.step;
      return {
        x: x + direction.x * (reach + width / 2) - width / 2,
        y: y + direction.y * (reach + height / 2) - height / 2,
        width,
        height,
      };
    });
  }).flat();
  const free = all.filter((box) => {
    return _isFree({ box, obstacles });
  });
  return (
    free.find((box) => {
      return _isAtOwnCircle({ box, circle, circles: obstacles.circles });
    }) ??
    free[0] ??
    all[0]
  );
}

/** Where a point lies around a middle, clockwise from the top, from 0 to 1. */
function _getTurn({ x, y }: Point): number {
  // A tile in the very middle goes last.
  return Math.hypot(x, y) < 1e-6
    ? 1
    : (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
}

/** A site's circle, and its tiles as they stand around the same middle. */
function _getSitePack({
  site,
  areaPerUnit,
}: Readonly<{
  site: Input["sites"][number];
  areaPerUnit: number;
}>): SitePack {
  const side = Math.sqrt(areaPerUnit);
  const numColumns = Math.ceil(Math.sqrt(site.value));
  const numRows = Math.ceil(site.value / numColumns);
  const [x, y] = [AREA_MAP.x + site.x * 4, AREA_MAP.y + site.y * 4];
  const [width, height] = [numColumns * side, numRows * side];
  const pack = { x: x - width / 2, y: y - height / 2, width, height };
  return {
    x,
    y,
    radius: Math.sqrt((site.value * areaPerUnit) / Math.PI),
    side,
    pack,
    // In the order in which the parts of the circle fill.
    tiles: Array.from({ length: site.value }, (_, unit) => {
      return {
        x: ((unit % numColumns) + 0.5) * side - width / 2,
        y: (Math.floor(unit / numColumns) + 0.5) * side - height / 2,
      };
    })
      .sort((one, other) => {
        return _getTurn(one) - _getTurn(other);
      })
      .map((middle) => {
        return { x: x + middle.x - side / 2, y: y + middle.y - side / 2 };
      }),
  };
}

/** Whether a site's tiles leave the map or come too close to another site. */
function _isPackInTheWay({
  own: { pack },
  others,
}: Readonly<{ own: SitePack; others: readonly SitePack[] }>): boolean {
  return (
    !_isInMap({ box: pack, margin: 1 }) ||
    others.some((other) => {
      const distance = _getBoxDistance({ box: pack, x: other.x, y: other.y });
      return distance < other.radius + GAP || !_isApart([pack, other.pack]);
    })
  );
}

function _getTilesInList({
  tiles,
  side,
  index,
}: Readonly<{ tiles: Point[]; side: number; index: number }>): Point[] {
  const { y, rowHeight, toValue, tilesX } = AREA_LIST;
  return tiles.map((_, unit) => {
    return {
      x: tilesX + unit * side,
      y: y + index * rowHeight + toValue - side / 2,
    };
  });
}

/** The texts at the circles, for one choice of tiles that stand on the map. */
type TextPlaces = {
  tags: Box[];
  callouts: Box[];
  isEachAtOwnCircle: boolean;
};

/** Finds a place for one text after the other, clear of those before it. */
function _getTextPlaces({
  packs,
  needsCallout,
  inList,
  tagSize,
}: Readonly<{
  packs: readonly SitePack[];
  needsCallout: readonly boolean[];
  /** Whether the tiles of each site stand in the list. */
  inList: readonly boolean[];
  tagSize: TextSize;
}>): TextPlaces {
  const tiles = packs.flatMap(({ pack }, index) => {
    return inList[index] ? [] : [pack];
  });
  // Each site gets its number, then its value if that stands beside it.
  const wanted = needsCallout.flatMap((needs, index) => {
    return needs ? [index, index] : [index];
  });
  const boxes = wanted.reduce<Box[]>((placed, index) => {
    const obstacles = { circles: packs, boxes: [...tiles, ...placed] };
    const circle = packs[index];
    return [...placed, _getTextPlace({ circle, size: tagSize, obstacles })];
  }, []);
  return {
    tags: packs.map((_, index) => {
      return boxes[wanted.indexOf(index)];
    }),
    callouts: packs.map((_, index) => {
      return boxes[wanted.lastIndexOf(index)];
    }),
    isEachAtOwnCircle: boxes.every((box, index) => {
      const obstacles = {
        circles: packs,
        boxes: [...tiles, ...boxes.slice(0, index)],
      };
      const own = { box, circle: packs[wanted[index]], circles: packs };
      return _isFree({ box, obstacles }) && _isAtOwnCircle(own);
    }),
  };
}

/**
 * Where every site, its tiles and the texts at its circle stand. Circles stay
 * on the authored places. Tiles stand around the same middle, or in the list
 * where the map has no room for them. The texts take the closest free place at
 * their circle. If sites stand so close that a number would end up at another
 * one's circle, all tiles stand in the list.
 */
export function getAreaSitePlaces({
  input: { sites, areaPerUnit },
  needsCallout,
  tagSize,
}: Readonly<{
  input: Pick<Input, "sites" | "areaPerUnit">;
  /** Whether the disc of each site is too small for its value. */
  needsCallout: readonly boolean[];
  /** The room of the widest number or value. */
  tagSize: TextSize;
}>): AreaSitePlace[] {
  const packs = sites.map((site) => {
    return _getSitePack({ site, areaPerUnit });
  });
  const inTheWay = packs.map((own) => {
    const others = packs.filter(valNotEq(own));
    return _isPackInTheWay({ own, others });
  });
  const texts = { packs, needsCallout, tagSize };
  const usual = _getTextPlaces({ ...texts, inList: inTheWay });
  const inList = inTheWay.map((isInTheWay) => {
    return isInTheWay || !usual.isEachAtOwnCircle;
  });
  const { tags, callouts } = usual.isEachAtOwnCircle
    ? usual
    : _getTextPlaces({ ...texts, inList });
  const getMiddle = ({ x, y, width, height }: Box): Point => {
    return { x: x + width / 2, y: y + height / 2 };
  };
  return packs.map(({ pack: _pack, tiles, ...circle }, index) => {
    return {
      ...circle,
      hasTilesInList: inList[index],
      tiles: inList[index]
        ? _getTilesInList({ tiles, side: circle.side, index })
        : tiles,
      tag: getMiddle(tags[index]),
      callout: getMiddle(callouts[index]),
    };
  });
}
