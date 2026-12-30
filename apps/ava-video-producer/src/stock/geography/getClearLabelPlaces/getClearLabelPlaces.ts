import { prop } from "@avandar/utils";
import { cacheByContent } from "../../caching/cacheByContent/cacheByContent";

type Point = { x: number; y: number };
type Line = readonly [Readonly<Point>, Readonly<Point>];
type Box = { left: number; top: number; right: number; bottom: number };

/** A label, by the point it belongs to and half its size. */
export type LabelToPlace = Point & { halfWidth: number; halfHeight: number };

/** Where the center of a label stands. */
export type ClearLabelPlace = Point & {
  /** How far it stands from its point. */
  reach: number;
  /** Whether it covers nothing there. */
  isClear: boolean;
};

/** The labels, and everything that they have to keep clear of. */
export type ClearLabelOptions = {
  labels: readonly LabelToPlace[];
  /** Points that stay free, each with the free space around it. */
  marks: ReadonlyArray<Point & { radius: number }>;
  /** Straight lines that stay free. */
  lines: readonly Line[];
  /** Areas that are taken already. */
  boxes: readonly Box[];
  /** No label leaves it. */
  area: Box;
  /** The distances from the point that are tried, the best one first. */
  reaches: readonly number[];
  /** Beyond this distance a line leads from the point to the label. */
  leaderReach?: number;
};

/** What stays free between a label and a line, half the line included. */
const LINE_GAP = 5;
/** What stays free between two labels. */
const LABEL_GAP = 3;
/** How much worse it is to cover something than to stand a step farther. */
const COSTS = { box: 1000, mark: 1000, line: 100, step: 1 } as const;
/** Above first, then in small turns to both sides. */
const NUM_DIRECTIONS = 32;
const DIRECTIONS = Array.from({ length: NUM_DIRECTIONS }, (_, index) => {
  const turn = index % 2 ? (index + 1) / 2 : -index / 2;
  const angle = -Math.PI / 2 + (turn * 2 * Math.PI) / NUM_DIRECTIONS;
  return { x: index ? Math.cos(angle) : 0, y: Math.sin(angle) };
});

function _getBox({
  center: { x, y },
  label: { halfWidth, halfHeight },
  gap,
}: Readonly<{ center: Point; label: LabelToPlace; gap: number }>): Box {
  return {
    left: x - halfWidth - gap,
    top: y - halfHeight - gap,
    right: x + halfWidth + gap,
    bottom: y + halfHeight + gap,
  };
}

/** The stretch of a line, from 0 to 1, that lies between two edges. */
function _getStretch({
  from,
  to,
  edges: [low, high],
}: Readonly<{
  from: number;
  to: number;
  edges: readonly [number, number];
}>): [number, number] {
  if (from === to) {
    return from > low && from < high ? [0, 1] : [1, 0];
  }
  const ends = [(low - from) / (to - from), (high - from) / (to - from)];
  return [Math.min(...ends), Math.max(...ends)];
}

/** Whether a straight line runs through a box or ends in it. */
function _isStriking({
  line: [from, to],
  box,
}: Readonly<{ line: Line; box: Box }>): boolean {
  const across = _getStretch({
    from: from.x,
    to: to.x,
    edges: [box.left, box.right],
  });
  const down = _getStretch({
    from: from.y,
    to: to.y,
    edges: [box.top, box.bottom],
  });
  return Math.max(across[0], down[0], 0) < Math.min(across[1], down[1], 1);
}

function _isOverlapping([one, other]: readonly [Box, Box]): boolean {
  return (
    one.left < other.right &&
    other.left < one.right &&
    one.top < other.bottom &&
    other.top < one.bottom
  );
}

/** How far a point lies from a box, 0 inside it. */
function _getGap({ point, box }: Readonly<{ point: Point; box: Box }>): number {
  return Math.hypot(
    Math.max(box.left - point.x, point.x - box.right, 0),
    Math.max(box.top - point.y, point.y - box.bottom, 0),
  );
}

type Candidate = Point & { reach: number; step: number };

/** Every place around a point that lies in the area, the best first. */
function _getCandidates({
  label,
  options: { reaches, area },
}: Readonly<{ label: LabelToPlace; options: ClearLabelOptions }>): Candidate[] {
  return reaches
    .flatMap((reach, step) => {
      return DIRECTIONS.map((direction) => {
        const x = label.x + direction.x * reach;
        return { x, y: label.y + direction.y * reach, reach, step };
      });
    })
    .filter((center) => {
      const box = _getBox({ center, label, gap: 0 });
      return (
        box.left >= area.left &&
        box.top >= area.top &&
        box.right <= area.right &&
        box.bottom <= area.bottom
      );
    });
}

type Placed = { label: LabelToPlace; place: ClearLabelPlace };

/** What a place covers, as a cost. 0 when it covers nothing. */
function _getCoverCost({
  label,
  place,
  placed,
  options: { marks, lines, boxes, leaderReach = Infinity },
}: Readonly<{
  label: LabelToPlace;
  place: Candidate;
  placed: readonly Placed[];
  options: ClearLabelOptions;
}>): number {
  const box = _getBox({ center: place, label, gap: 0 });
  const wideBox = _getBox({ center: place, label, gap: LINE_GAP });
  const leaders = placed.flatMap((other): Line[] => {
    return other.place.reach > leaderReach ? [[other.label, other.place]] : [];
  });
  const numLines = [...lines, ...leaders].filter((line) => {
    return _isStriking({ line, box: wideBox });
  }).length;
  const numMarks = marks.filter((mark) => {
    return _getGap({ point: mark, box }) < mark.radius;
  }).length;
  const labelBoxes = placed.map((other) => {
    return _getBox({ center: other.place, label: other.label, gap: LABEL_GAP });
  });
  const numBoxes = [...boxes, ...labelBoxes].filter((other) => {
    return (
      _isOverlapping([box, other]) ||
      (place.reach > leaderReach &&
        _isStriking({ line: [label, place], box: other }))
    );
  }).length;
  return numBoxes * COSTS.box + numMarks * COSTS.mark + numLines * COSTS.line;
}

function _getClearLabelPlaces(
  options: Readonly<ClearLabelOptions>,
): ClearLabelPlace[] {
  return options.labels
    .reduce<Placed[]>((placed, label) => {
      const costs = _getCandidates({ label, options }).map((place) => {
        const cover = _getCoverCost({ label, place, placed, options });
        return { place, cover, cost: cover + place.step * COSTS.step };
      });
      const nowhere = {
        place: { x: label.x, y: label.y, reach: 0, step: 0 },
        cover: Infinity,
        cost: Infinity,
      };
      const { place, cover } = costs.reduce((best, candidate) => {
        return candidate.cost < best.cost ? candidate : best;
      }, nowhere);
      const { x, y, reach } = place;
      const isClear = cover === 0;
      return [...placed, { label, place: { x, y, reach, isClear } }];
    }, [])
    .map(prop("place"));
}

/**
 * A place for every label on a map or a plot, near the point it belongs to and
 * clear of the marks, the lines, the taken areas and the labels before it.
 * Pass every line that is drawn at some time, so that a label can stay where it
 * is for the whole graphic, for example the number of a stop between roads that
 * are drawn later. Several labels of one point each get a place. Where nothing
 * is free, a label gets the place that covers least, and says so. The places
 * are worked out once for a whole clip.
 */
export const getClearLabelPlaces: (
  options: Readonly<ClearLabelOptions>,
) => ClearLabelPlace[] = cacheByContent(_getClearLabelPlaces);
