import { LANE } from "../backfillPlaces.constants";
import { getChipBox, type Box, type Point } from "./dayColumnHelpers";

/** Points of the bend from the tray to the lane, and of the corner in it. */
const NUM_BEND_POINTS = 21;
const NUM_CORNER_POINTS = 6;
/** The corner in which a report turns from its lane to its place. */
const CORNER = 12;
/** The least way down in which a report can get to its lane. */
const SHORTEST_BEND = 42;
/** What stays free on every side of a report in the air. */
const CLEARANCE = 2;
/** The way is looked at this often, in units of the stage. */
const LOOK_EVERY = 3;

function _getMix({
  from,
  to,
  share,
}: Readonly<{ from: number; to: number; share: number }>): number {
  return from + (to - from) * share;
}

/**
 * The way of a report that leaves the tray downward, bends over to the lane
 * beside its column and turns into its place from there.
 */
function _getWay({
  start,
  end,
  bend,
}: Readonly<{ start: Point; end: Point; bend: number }>): Point[] {
  const lane = end.x + LANE;
  const bendPoints = Array.from({ length: NUM_BEND_POINTS }, (_, step) => {
    const share = step / (NUM_BEND_POINTS - 1);
    // Upright at both ends, like a cubic with its handles half way down.
    const across = share * share * (3 - 2 * share);
    const down = 1.5 * share * (1 - share) + share ** 3;
    return {
      x: _getMix({ from: start.x, to: lane, share: across }),
      y: start.y + bend * down,
    };
  });
  const cornerPoints = Array.from({ length: NUM_CORNER_POINTS }, (_, step) => {
    const angle = ((step / (NUM_CORNER_POINTS - 1)) * Math.PI) / 2;
    return {
      x: lane - CORNER * (1 - Math.cos(angle)),
      y: end.y - CORNER * (1 - Math.sin(angle)),
    };
  });
  return [...bendPoints, ...cornerPoints, end];
}

function _isMeeting({
  first,
  second,
}: Readonly<{ first: Box; second: Box }>): boolean {
  return (
    first.left < second.right + CLEARANCE &&
    second.left < first.right + CLEARANCE &&
    first.top < second.bottom + CLEARANCE &&
    second.top < first.bottom + CLEARANCE
  );
}

function _isClear({
  way,
  obstacles,
}: Readonly<{ way: readonly Point[]; obstacles: readonly Box[] }>): boolean {
  return way.slice(1).every((to, index) => {
    const from = way[index];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const numLooks = Math.max(1, Math.ceil(length / LOOK_EVERY));
    return Array.from({ length: numLooks }, (_, look) => {
      const share = (look + 1) / numLooks;
      return getChipBox({
        x: _getMix({ from: from.x, to: to.x, share }),
        y: _getMix({ from: from.y, to: to.y, share }),
      });
    }).every((chip) => {
      return !obstacles.some((obstacle) => {
        return _isMeeting({ first: chip, second: obstacle });
      });
    });
  });
}

/**
 * The way of a report from the tray to its place that passes no column, no
 * number and no word, or undefined if there is none. The widest bend comes
 * first. A sharper one stays above high columns.
 */
export function findFlightFromTray({
  start,
  end,
  obstacles,
}: Readonly<{
  start: Point;
  end: Point;
  /** Everything but the report's own column, which its lane keeps clear of. */
  obstacles: readonly Box[];
}>): Point[] | undefined {
  const widest = end.y - CORNER - start.y;
  return [widest, 0.6 * widest, SHORTEST_BEND]
    .filter((bend) => {
      return bend >= SHORTEST_BEND && bend <= widest;
    })
    .map((bend) => {
      return _getWay({ start, end, bend });
    })
    .find((way) => {
      return _isClear({ way, obstacles });
    });
}
