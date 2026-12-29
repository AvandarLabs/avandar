import {
  type Box,
  getPagePoint,
  KEY_RADIUS,
  PAGE,
  type Point,
  RING_RADIUS,
} from "../reviewLayout.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PdfNearestLabelReview.schema";

/** A straight line between two places. */
type Line = { from: Point; to: Point };

/** The figure's words on the page. */
export type FigurePlace = {
  fontSize: FitTextSize;
  /** From the top of its letters to under their descenders. */
  box: Box;
  /** The baseline. */
  y: number;
  /** Where a line from the figure's place meets words that stand apart. */
  leader: Point | undefined;
};

/** Where everything stands that is printed beside the three places. */
export type PagePlaces = {
  figure: FigurePlace;
  /** The center of the key of each name. */
  keys: Point[];
};

/** From one tried place to the next. */
const STEP = 6;
/** What stays free around the lines, half of the heaviest one included. */
const LINE_MARGIN = 6;
/** What stays free around the center of a ring. */
const RING_MARGIN = RING_RADIUS + 5;
/** What stays free between words, keys and the edge of the page. */
const GAP = 6;
/** Letters reach this much of their size over and under the baseline. */
const LETTERS = { above: 0.8, below: 0.3 };
/** The figure gets smaller before it moves further away than this. */
const FARTHEST = 60;
/** Words this near to their place need no line to it. */
const NEAR = 20;
/** What it costs a key if its line runs over something else. */
const CROSSING_COST = 200;
/** Of two places as near, the more centered one is taken. */
const CENTERING = 0.1;
/** A line to words ends this far before them. */
const LEADER_GAP = 4;
/** The room of a key, its outline included. */
const KEY_SIZE = 2 * KEY_RADIUS + 2;

/** A box with a margin on all sides. */
function _getGrown({ box, by }: Readonly<{ box: Box; by: number }>): Box {
  return {
    x: box.x - by,
    y: box.y - by,
    width: box.width + 2 * by,
    height: box.height + 2 * by,
  };
}

/** The place in a box that is nearest to a point. */
function _getNearest({ box, point }: Readonly<{ box: Box; point: Point }>) {
  return {
    x: Math.min(box.x + box.width, Math.max(box.x, point.x)),
    y: Math.min(box.y + box.height, Math.max(box.y, point.y)),
  };
}

/** Where the line from a point to its words ends, or undefined next to them. */
function _getLeaderEnd({
  box,
  point,
}: Readonly<{ box: Box; point: Point }>): Point | undefined {
  const { x, y } = _getNearest({ box, point });
  const distance = Math.hypot(x - point.x, y - point.y);
  const share = 1 - LEADER_GAP / distance;
  return distance > NEAR
    ? {
        x: point.x + share * (x - point.x),
        y: point.y + share * (y - point.y),
      }
    : undefined;
}

/** From a point to the nearest place in a box. */
function _getDistance({ box, point }: Readonly<{ box: Box; point: Point }>) {
  const nearest = _getNearest({ box, point });
  return Math.hypot(nearest.x - point.x, nearest.y - point.y);
}

/** Whether a line passes through a box: a slab for each axis. */
function _isCrossing({ line, box }: Readonly<{ line: Line; box: Box }>) {
  const slabs = [
    { at: line.from.x, by: line.to.x - line.from.x, min: box.x, w: box.width },
    { at: line.from.y, by: line.to.y - line.from.y, min: box.y, w: box.height },
  ].map(({ at, by, min, w }) => {
    if (Math.abs(by) < 1e-9) {
      return at > min && at < min + w ? [0, 1] : [1, 0];
    }
    const ends = [(min - at) / by, (min + w - at) / by];
    return [Math.min(...ends), Math.max(...ends)];
  });
  const enters = Math.max(0, slabs[0][0], slabs[1][0]);
  return enters < Math.min(1, slabs[0][1], slabs[1][1]);
}

/** Whether one line runs over another. */
function _isOverLine({
  leader,
  line,
}: Readonly<{ leader: Line; line: Line }>): boolean {
  const getSide = ({ of, point }: { of: Line; point: Point }): number => {
    return Math.sign(
      (of.to.x - of.from.x) * (point.y - of.from.y) -
        (of.to.y - of.from.y) * (point.x - of.from.x),
    );
  };
  return (
    getSide({ of: line, point: leader.from }) *
      getSide({ of: line, point: leader.to }) <
      0 &&
    getSide({ of: leader, point: line.from }) *
      getSide({ of: leader, point: line.to }) <
      0
  );
}

/** What is on the page already. */
type Obstacles = { lines: Line[]; points: Point[]; boxes: Box[] };

/** Whether nothing on the page comes too close to a box. */
function _isFree({
  box,
  obstacles,
}: Readonly<{ box: Box; obstacles: Obstacles }>): boolean {
  const { lines, points, boxes } = obstacles;
  const onLines = _getGrown({ box, by: LINE_MARGIN });
  const apart = _getGrown({ box, by: GAP });
  return (
    points.every((point) => {
      return _getDistance({ box, point }) >= RING_MARGIN;
    }) &&
    lines.every((line) => {
      return !_isCrossing({ line, box: onLines });
    }) &&
    boxes.every((other) => {
      return (
        apart.x >= other.x + other.width ||
        other.x >= apart.x + apart.width ||
        apart.y >= other.y + other.height ||
        other.y >= apart.y + apart.height
      );
    })
  );
}

/**
 * Places for a box around a point, as far from it as the reach says, on a net
 * that starts at the point.
 */
function _listBoxes({
  point,
  width,
  height,
  reach,
}: Readonly<{
  point: Point;
  width: number;
  height: number;
  reach: number;
}>): Box[] {
  const getSteps = ({
    half,
    start,
    end,
  }: Readonly<{ half: number; start: number; end: number }>): number[] => {
    const first = Math.ceil(Math.max(start + half, -half - reach) / STEP);
    const last = Math.floor(Math.min(end - half, half + reach) / STEP);
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => {
      return (first + index) * STEP;
    });
  };
  const inner = _getGrown({ box: PAGE, by: -GAP });
  const [left, top] = [inner.x - point.x, inner.y - point.y];
  const rows = getSteps({
    half: height / 2,
    start: top,
    end: top + inner.height,
  });
  const columns = getSteps({
    half: width / 2,
    start: left,
    end: left + inner.width,
  });
  return columns.flatMap((dx) => {
    return rows.map((dy) => {
      const x = point.x + dx - width / 2;
      return { x, y: point.y + dy - height / 2, width, height };
    });
  });
}

/** What a place costs: the way to it, and whatever that way runs over. */
function _getCost({
  box,
  point,
  obstacles: { lines, points, boxes },
}: Readonly<{ box: Box; point: Point; obstacles: Obstacles }>): number {
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const leader = { from: point, to: _getNearest({ box, point }) };
  const isOver =
    boxes.some((other) => {
      return _isCrossing({ line: leader, box: other });
    }) ||
    points.some((other) => {
      const by = RING_RADIUS + 2;
      const ring = _getGrown({ box: { ...other, width: 0, height: 0 }, by });
      const isElsewhere =
        Math.hypot(other.x - point.x, other.y - point.y) > RING_MARGIN;
      return isElsewhere && _isCrossing({ line: leader, box: ring });
    }) ||
    lines.some((line) => {
      return _isOverLine({ leader, line });
    });
  return (
    _getDistance({ box, point }) +
    CENTERING * Math.hypot(center.x - point.x, center.y - point.y) +
    (isOver ? CROSSING_COST : 0)
  );
}

type FindBoxOptions = {
  point: Point;
  width: number;
  height: number;
  reach: number;
  obstacles: Obstacles;
};

/** The free box that costs least, within reach of its point if possible. */
function _findBox({
  point,
  obstacles,
  ...size
}: Readonly<FindBoxOptions>): { box: Box; cost: number } | undefined {
  const costs = _listBoxes({ point, ...size })
    .filter((box) => {
      return _isFree({ box, obstacles });
    })
    .map((box) => {
      return { box, cost: _getCost({ box, point, obstacles }) };
    });
  return costs.length === 0
    ? undefined
    : costs.reduce((best, place) => {
        return place.cost < best.cost ? place : best;
      });
}

/** The size of the figure's letters and the box they take. */
type FigureBox = { fontSize: FitTextSize; box: Box; cost: number };

/** The largest size at which the figure has room near its place. */
function _getFigureBox({
  point,
  widthShare,
  sizes,
  obstacles,
}: Readonly<{
  point: Point;
  widthShare: number;
  sizes: readonly FitTextSize[];
  obstacles: Obstacles;
}>): FigureBox {
  const smallest = sizes[sizes.length - 1];
  const getSize = (fontSize: FitTextSize) => {
    const height = (LETTERS.above + LETTERS.below) * fontSize;
    return { width: widthShare * fontSize, height };
  };
  const findAt = ({
    fontSize,
    reach,
  }: Readonly<{ fontSize: FitTextSize; reach: number }>) => {
    const size = getSize(fontSize);
    const found = _findBox({ point, obstacles, ...size, reach });
    return found ? { ...found, fontSize } : undefined;
  };
  const near = sizes.reduce<FigureBox | undefined>((found, fontSize) => {
    const place = found ?? findAt({ fontSize, reach: FARTHEST });
    return place && place.cost < CROSSING_COST ? place : undefined;
  }, undefined);
  return (
    near ??
    findAt({ fontSize: smallest, reach: Infinity }) ?? {
      ...{ fontSize: smallest, cost: 0 },
      // Letters that fit nowhere start at the edge of the page.
      box: { x: PAGE.x + GAP, y: PAGE.y + GAP, ...getSize(smallest) },
    }
  );
}

/** The boxes of the keys, each as near to its point as there is room. */
function _getKeyBoxes({
  from,
  ends,
  lines,
}: Readonly<{ from: Point; ends: readonly Point[]; lines: Line[] }>): Box[] {
  const size = { width: KEY_SIZE, height: KEY_SIZE };
  return ends.reduce<Box[]>((boxes, point, index) => {
    const obstacles = { lines, points: [from, ...ends], boxes };
    const place =
      _findBox({ point, obstacles, ...size, reach: FARTHEST }) ??
      _findBox({ point, obstacles, ...size, reach: Infinity });
    return [
      ...boxes,
      place?.box ?? {
        ...{ x: PAGE.x + GAP + index * (KEY_SIZE + GAP), y: PAGE.y + GAP },
        ...size,
      },
    ];
  }, []);
}

/**
 * Finds places for the keys of the two names and for the figure's words, as
 * near to their points as the lines of the distances leave room.
 */
export function getPagePlaces({
  input,
  widthShare,
  sizes,
}: Readonly<{
  input: Input;
  /** The width of the figure as a share of its size. */
  widthShare: number;
  /** The sizes the figure may have, the largest first. */
  sizes: readonly FitTextSize[];
}>): PagePlaces {
  const from = getPagePoint(input.figure);
  const ends = input.labels.map(getPagePoint);
  const lines = ends.map((to) => {
    return { from, to };
  });
  const boxes = _getKeyBoxes({ from, ends, lines });
  const keys = boxes.map(({ x, y }) => {
    return { x: x + KEY_SIZE / 2, y: y + KEY_SIZE / 2 };
  });
  const leaders = ends.map((end, index) => {
    return { from: end, to: keys[index] };
  });
  const { box, fontSize } = _getFigureBox({
    ...{ point: from, widthShare, sizes },
    obstacles: {
      ...{ points: [from, ...ends], boxes },
      lines: [...lines, ...leaders],
    },
  });
  return {
    keys,
    figure: {
      ...{ box, fontSize },
      y: box.y + LETTERS.above * fontSize,
      leader: _getLeaderEnd({ box, point: from }),
    },
  };
}
