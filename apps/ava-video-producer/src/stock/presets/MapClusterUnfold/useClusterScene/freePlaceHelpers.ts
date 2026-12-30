import { MAP_PLOT } from "../MapClusterUnfold.constants";

type Point = { x: number; y: number };
/** The room of a text or of a line, from its upper left corner. */
type Box = Point & { width: number; height: number };
type Circle = Point & { radius: number };

/** What a new text has to keep clear of. */
export type Obstacles = { circles: readonly Circle[]; boxes: readonly Box[] };

type Size = { width: number; height: number };

/** The line from a mark to its text. */
export type Leader = { from: Point; to: Point };

/** Where a text goes, and the line back to its mark if it stands apart. */
export type FreePlace = Box & { leader?: Leader };

/** Between a text and its own mark, and between it and anything else. */
const GAP = { own: 5, other: 5 };
/** Farther from its mark than this, a text needs a line to it. */
const LONGEST_GAP = 9;
/** Between a line and a text it passes. */
const LINE_GAP = 2;
/** Between the end of a line and its own text. */
const END_GAP = 3;
/** From one try to the next, away from the mark. */
const REACH = { step: 3, numSteps: 60 };
/** Right, left, below and above come before the directions in between. */
const DIRECTIONS = [0, 8, 4, 12, 1, 15, 7, 9, 2, 14, 6, 10, 3, 13, 5, 11].map(
  (sixteenth) => {
    const angle = (sixteenth * Math.PI) / 8;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  },
);
/** The parts in which a line is checked. */
const NUM_LINE_PARTS = 24;

function _getDistance({ box, x, y }: Readonly<{ box: Box } & Point>): number {
  return Math.hypot(
    Math.max(0, box.x - x, x - box.x - box.width),
    Math.max(0, box.y - y, y - box.y - box.height),
  );
}

function _isApart([one, other]: readonly [Box, Box]): boolean {
  const gap = GAP.other;
  return (
    one.x + one.width + gap <= other.x ||
    other.x + other.width + gap <= one.x ||
    one.y + one.height + gap <= other.y ||
    other.y + other.height + gap <= one.y
  );
}

function _isFree({
  box,
  mark,
  obstacles: { circles, boxes },
}: Readonly<{ box: Box; mark: Circle; obstacles: Obstacles }>): boolean {
  const { x, y, width, height } = MAP_PLOT;
  const isInMap =
    box.x >= x + GAP.other &&
    box.y >= y + GAP.other &&
    box.x + box.width <= x + width - GAP.other &&
    box.y + box.height <= y + height - GAP.other;
  return (
    isInMap &&
    circles.every((circle) => {
      const isOwn = circle.x === mark.x && circle.y === mark.y;
      const gap = isOwn ? 0 : GAP.other;
      return _getDistance({ box, ...circle }) >= circle.radius + gap;
    }) &&
    boxes.every((other) => {
      return _isApart([box, other]);
    })
  );
}

/** The line from the edge of a mark to just before the closest box edge. */
function _getLeader({
  box,
  mark,
}: Readonly<{ box: Box; mark: Circle }>): Leader {
  const to = {
    x: Math.min(Math.max(mark.x, box.x - END_GAP), box.x + box.width + END_GAP),
    y: Math.min(
      Math.max(mark.y, box.y - END_GAP),
      box.y + box.height + END_GAP,
    ),
  };
  const share = mark.radius / Math.hypot(to.x - mark.x, to.y - mark.y);
  const from = {
    x: mark.x + (to.x - mark.x) * share,
    y: mark.y + (to.y - mark.y) * share,
  };
  return { from, to };
}

/** Points along a line, as boxes without a size. */
function _getLineParts({ from, to }: Leader): Box[] {
  return Array.from({ length: NUM_LINE_PARTS + 1 }, (_, part) => {
    const at = part / NUM_LINE_PARTS;
    return {
      x: from.x + (to.x - from.x) * at,
      y: from.y + (to.y - from.y) * at,
      width: 0,
      height: 0,
    };
  });
}

/** Whether a line passes every text, and every mark but its own as well. */
function _isLeaderFree({
  leader,
  mark,
  obstacles: { circles, boxes },
  mayCrossMarks,
}: Readonly<{
  leader: Leader;
  mark: Circle;
  obstacles: Obstacles;
  mayCrossMarks: boolean;
}>): boolean {
  return _getLineParts(leader).every((part) => {
    return (
      circles.every((circle) => {
        const isOwn = circle.x === mark.x && circle.y === mark.y;
        const mayCross = isOwn || mayCrossMarks;
        return (
          mayCross || _getDistance({ box: part, ...circle }) > circle.radius
        );
      }) &&
      boxes.every((box) => {
        return _getDistance({ box, x: part.x, y: part.y }) > LINE_GAP;
      })
    );
  });
}

/** Every place a text is tried in, the closest ones first. */
function _getTries({
  mark,
  size: { width, height },
}: Readonly<{ mark: Circle; size: Size }>): Box[] {
  return Array.from({ length: REACH.numSteps }, (_, step) => {
    const reach = mark.radius + GAP.own + step * REACH.step;
    return DIRECTIONS.map((direction) => {
      return {
        x: mark.x + direction.x * (reach + width / 2) - width / 2,
        y: mark.y + direction.y * (reach + height / 2) - height / 2,
        width,
        height,
      };
    });
  }).flat();
}

/**
 * The free place closest to a mark for something that belongs to it. A text
 * that has to stand apart from its mark gets a short line to it. Undefined
 * where the map has no room at all.
 */
export function getFreePlace({
  mark,
  size,
  obstacles,
}: Readonly<{
  mark: Circle;
  size: Size;
  obstacles: Obstacles;
}>): FreePlace | undefined {
  const isNear = (box: Box): boolean => {
    return _getDistance({ box, ...mark }) <= mark.radius + LONGEST_GAP;
  };
  const free = _getTries({ mark, size }).filter((box) => {
    return _isFree({ box, mark, obstacles });
  });
  const getClosest = (mayCrossMarks: boolean): Box | undefined => {
    return free.find((box) => {
      const leader = _getLeader({ box, mark });
      return (
        isNear(box) || _isLeaderFree({ leader, mark, obstacles, mayCrossMarks })
      );
    });
  };
  // Only a point with marks all around it needs a line across one of them.
  const place = getClosest(false) ?? getClosest(true);
  return place && !isNear(place)
    ? { ...place, leader: _getLeader({ box: place, mark }) }
    : place;
}

/** The room a placed text and its line take away from the next one. */
export function getBoxesFromPlace({ leader, ...box }: FreePlace): Box[] {
  return leader ? [box, ..._getLineParts(leader)] : [box];
}
