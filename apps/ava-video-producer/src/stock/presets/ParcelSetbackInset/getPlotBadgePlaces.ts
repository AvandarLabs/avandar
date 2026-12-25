import { BADGE, MAP } from "./setbackPlaces.constants";
import type { Box } from "./getMapBoxFromRect";

type Point = { x: number; y: number };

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

function _isOnCard({ x, y }: Point): boolean {
  const { card } = MAP;
  return (
    Math.min(x - card.x, card.x + card.width - x) >= BADGE.cardRoom &&
    Math.min(y - card.y, card.y + card.height - y) >= BADGE.cardRoom
  );
}

/**
 * The middle of each plot's number, beside the plot and closer to it than to
 * any other one. It covers no plot, so that lines and hatch stay visible.
 */
export function getPlotBadgePlaces(boxes: readonly Box[]): Point[] {
  return boxes.reduce<Point[]>((placed, own) => {
    const others = boxes.filter((box) => {
      return box !== own;
    });
    const getMargin = (point: Point): number => {
      const distances = others.map((box) => {
        return _getDistance({ point, box });
      });
      return Math.min(...distances) - BADGE.room;
    };
    const free = _getPlacesAround(own).filter((point) => {
      return (
        _isOnCard(point) &&
        getMargin(point) >= 0 &&
        placed.every(({ x, y }) => {
          return Math.hypot(x - point.x, y - point.y) >= 2 * BADGE.cardRoom;
        })
      );
    });
    const [first, ...rest] = free;
    const place =
      free.find((point) => {
        return getMargin(point) >= MARGIN;
      }) ??
      // Between close neighbors the place farthest from them is the clearest.
      rest.reduce<Point | undefined>((best, point) => {
        return best && getMargin(point) > getMargin(best) ? point : best;
      }, first);
    const inside = { x: own.x + BADGE.room, y: own.y + BADGE.room };
    return [...placed, place ?? inside];
  }, []);
}
