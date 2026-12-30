import { BADGE } from "./setbackPlaces.constants";
import type { Box } from "./getMapBoxFromRect";

type Point = { x: number; y: number };
type Option = { point: Point; margin: number };

/** From one place that is tried beside a plot to the next. */
const STEP = 4;
/** How much farther another plot has to be than the badge's own. */
const MARGIN = 6;

/** How far a point is from a box, or 0 inside it. */
function _getDistance({
  point: { x, y },
  box,
}: Readonly<{ point: Point; box: Box }>): number {
  return Math.hypot(
    Math.max(0, box.x - x, x - box.x - box.width),
    Math.max(0, box.y - y, y - box.y - box.height),
  );
}

/** The middles of the badges that fit along one side, from its start. */
function _getSteps({
  start,
  length,
}: Readonly<{ start: number; length: number }>): number[] {
  const free = length - 2 * BADGE.radius;
  return free <= 0
    ? [start + length / 2]
    : Array.from({ length: Math.floor(free / STEP) + 1 }, (_, index) => {
        return start + BADGE.radius + index * STEP;
      });
}

/** Places above, below, left and right of a box, in this order. */
function _getPlacesAround({ x, y, width, height }: Box): Point[] {
  const across = _getSteps({ start: x, length: width });
  const down = _getSteps({ start: y, length: height });
  return [
    ...[y - BADGE.room, y + height + BADGE.room].flatMap((middle) => {
      return across.map((left) => {
        return { x: left, y: middle };
      });
    }),
    ...[x - BADGE.room, x + width + BADGE.room].flatMap((middle) => {
      return down.map((top) => {
        return { x: middle, y: top };
      });
    }),
  ];
}

/** The places beside a box, and how much room each leaves to other boxes. */
function _getOptions({
  own,
  boxes,
}: Readonly<{ own: Box; boxes: readonly Box[] }>): Option[] {
  const others = boxes.filter((box) => {
    return box !== own;
  });
  return _getPlacesAround(own).map((point) => {
    const distances = others.map((box) => {
      return _getDistance({ point, box });
    });
    return { point, margin: Math.min(...distances) - BADGE.room };
  });
}

function _getNumClear(options: readonly Option[]): number {
  return options.filter(({ margin }) => {
    return margin >= 0;
  }).length;
}

/**
 * The middle of each plot's number, beside the plot and closer to it than to
 * any other one. It covers no plot, so that lines and hatch stay visible.
 *
 * A narrow plot between two close neighbors may have no such place. Then its
 * number takes the place that reaches the least into them, and is painted
 * over their lines. The plots with the fewest places choose first.
 */
export function getPlotBadgePlaces(boxes: readonly Box[]): Point[] {
  const plots = boxes.map((own) => {
    const options = _getOptions({ own, boxes });
    return { own, options, numClear: _getNumClear(options) };
  });
  const inOrder = [...plots].sort((first, second) => {
    return first.numClear - second.numClear;
  });
  const places = inOrder.reduce<ReadonlyMap<Box, Point>>(
    (placed, { own, options }) => {
      const free = options.filter(({ point }) => {
        return [...placed.values()].every(({ x, y }) => {
          return Math.hypot(x - point.x, y - point.y) >= BADGE.apart;
        });
      });
      const clearest = free.reduce((best, option) => {
        return option.margin > best.margin ? option : best;
      });
      const { point } =
        free.find(({ margin }) => {
          return margin >= MARGIN;
        }) ?? clearest;
      return new Map([...placed, [own, point]]);
    },
    new Map(),
  );
  return boxes.map((box) => {
    return places.get(box)!;
  });
}
