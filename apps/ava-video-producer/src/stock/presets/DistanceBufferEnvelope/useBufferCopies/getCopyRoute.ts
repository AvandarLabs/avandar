import { propGte } from "@avandar/utils";
import {
  COPY_RADIUS,
  getResultPoint,
  PLOT,
  type StagePoint,
} from "../bufferLayout.constants";

/** The free lanes between the plot, the table and the result. */
const LANES = {
  /** Between the plot and the numbers of the rows. */
  gutterX: 428,
  /** Between the headings and the first row. */
  aisleY: 260,
  /** Between the distances and the result. */
  resultX: 681,
} as const;

/** The least room between the middle of a copy and what it passes. */
const CLEARANCE = 2 * COPY_RADIUS + 0.5;
/** Spots this close together are left at the same time, not passed. */
const TOGETHER = 2 * COPY_RADIUS;
/** From one exit out of the plot that is tried to the next. */
const EXIT_STEP = 6;

function _getDistanceToWay({
  spot,
  from,
  to,
}: Readonly<Record<"spot" | "from" | "to", StagePoint>>): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const along =
    ((spot.x - from.x) * dx + (spot.y - from.y) * dy) / (dx * dx + dy * dy);
  const share = Math.min(1, Math.max(0, along));
  return Math.hypot(spot.x - from.x - share * dx, spot.y - from.y - share * dy);
}

/** The exits out of the plot, the nearest to the aisle first. */
function _getExits(): StagePoint[] {
  const numSteps = Math.floor((PLOT.size - 2 * PLOT.inset) / EXIT_STEP);
  return Array.from({ length: numSteps + 1 }, (_, step) => {
    return PLOT.y + PLOT.inset + step * EXIT_STEP;
  })
    .concat(LANES.aisleY)
    .sort((first, second) => {
      return Math.abs(first - LANES.aisleY) - Math.abs(second - LANES.aisleY);
    })
    .map((y) => {
      return { x: LANES.gutterX, y };
    });
}

/**
 * The way of a copy from its point into the result. It leaves the plot
 * straight, past every other mark, and then keeps to the lanes between the
 * columns, so that it never crosses a word or a number.
 */
export function getCopyRoute({
  point,
  rank,
  marks,
}: Readonly<{
  point: StagePoint;
  /** Its place in the result, from 0. */
  rank: number;
  /** The middle of every mark in the plot. */
  marks: readonly StagePoint[];
}>): StagePoint[] {
  const passed = marks.filter((mark) => {
    return Math.hypot(mark.x - point.x, mark.y - point.y) >= TOGETHER;
  });
  const exits = _getExits().map((exit) => {
    const room = Math.min(
      ...passed.map((spot) => {
        return _getDistanceToWay({ spot, from: point, to: exit });
      }),
    );
    return { exit, room };
  });
  const { exit } =
    exits.find(propGte("room", CLEARANCE)) ??
    exits.reduce((widest, candidate) => {
      return candidate.room > widest.room ? candidate : widest;
    });
  const slot = getResultPoint(rank);
  return [
    point,
    exit,
    { x: LANES.gutterX, y: LANES.aisleY },
    { x: LANES.resultX, y: LANES.aisleY },
    { x: LANES.resultX, y: slot.y },
    slot,
  ];
}
