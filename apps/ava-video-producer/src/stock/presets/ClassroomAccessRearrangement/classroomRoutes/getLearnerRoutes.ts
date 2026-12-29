import { LANE_X } from "../classroomRoom.constants";
import { makeRouteFromCorners } from "./classroomRouteHelpers";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { Input } from "../ClassroomAccessRearrangement.schema";
import type { Route } from "./classroomRouteHelpers";
import { propEq } from "@avandar/utils";

/** One learner's way from the row they wait in to their seat. */
export type LearnerRoute = {
  /** The place of the learner in the roster. */
  learnerIndex: number;
  route: Route;
};

/** The row the learners wait in, and from one of them to the next. */
const WAITING = { y: 138, pitch: 48, numBeforeLane: 4 };
/** Between the waiting row and the floor. */
const CORRIDOR_Y = 203;
/** Past the table, on the side of the board and on the other one. */
const [ABOVE_Y, BELOW_Y] = [282, 456];
/** How far before a corner a learner starts to turn. */
const RADIUS = { corridor: 20, usual: 30 };

const LEFT = { x: 252, y: 372 };
const RIGHT = { x: 508, y: 372 };

function _above(x: number): Point {
  return { x, y: ABOVE_Y };
}

function _below(x: number): Point {
  return { x, y: BELOW_Y };
}

type Seats = Record<2 | 3 | 4 | 5 | 6, readonly Point[]>;
/**
 * The seats for each number of learners, in the order they are taken. The
 * first one is the end of the approach, and none of the others stands on it.
 */
const SEATS: Record<Input["resolvedLayout"], Seats> = {
  "shared-circle": {
    2: [LEFT, RIGHT],
    3: [LEFT, RIGHT, _above(380)],
    4: [LEFT, RIGHT, _below(380), _above(380)],
    5: [LEFT, RIGHT, _below(430), _below(330), _above(380)],
    6: [LEFT, RIGHT, _below(430), _above(430), _below(330), _above(330)],
  },
  // Open toward the board.
  "open-horseshoe": {
    2: [LEFT, _below(380)],
    3: [LEFT, RIGHT, _below(380)],
    4: [LEFT, RIGHT, _below(430), _below(330)],
    5: [LEFT, RIGHT, _below(380), _above(RIGHT.x), _above(LEFT.x)],
    6: [LEFT, RIGHT, _below(430), _above(RIGHT.x), _below(330), _above(LEFT.x)],
  },
};

/** Where a learner waits: in the order of the roster, left of the board. */
function _getWaitingPlace({
  learnerIndex,
  numLearners,
}: Readonly<{ learnerIndex: number; numLearners: number }>): Point {
  const lastBeforeLane = Math.min(numLearners, WAITING.numBeforeLane) - 1;
  return {
    x: LANE_X + (learnerIndex - lastBeforeLane) * WAITING.pitch,
    y: WAITING.y,
  };
}

/** The corners on the floor, from the lane to a seat. */
function _getFloorCorners(seat: Readonly<Point>): Point[] {
  return seat.x === RIGHT.x && seat.y === RIGHT.y
    ? [
        { x: LANE_X, y: ABOVE_Y },
        { x: seat.x, y: ABOVE_Y },
      ]
    : [{ x: LANE_X, y: seat.y }];
}

/** Down to the corridor, along it to the lane, in, and to the seat. */
function _getRoute({
  place,
  seat,
}: Readonly<{ place: Point; seat: Point }>): Route {
  const floorCorners = _getFloorCorners(seat).map((corner) => {
    return { ...corner, radius: RADIUS.usual };
  });
  return makeRouteFromCorners({
    start: place,
    corners:
      place.x === LANE_X
        ? floorCorners
        : [
            { x: place.x, y: CORRIDOR_Y, radius: RADIUS.corridor },
            { x: LANE_X, y: CORRIDOR_Y, radius: RADIUS.usual },
            ...floorCorners,
          ],
    end: seat,
  });
}

/**
 * The learner the approach is shown for: the first one on wheels, or without
 * one the first of the roster.
 */
function _getFocusIndex({
  learners,
}: Readonly<Pick<Input, "learners">>): number {
  return Math.max(
    0,
    learners.findIndex(propEq("movementIcon", "wheeled")),
  );
}

/**
 * The ways of all learners in the order they set out: the one the approach is
 * shown for, then the roster. Everything that follows a learner through the
 * room, and the line of the approach, reads its way from here.
 */
export function getLearnerRoutes({
  learners,
  resolvedLayout,
}: Readonly<Pick<Input, "learners" | "resolvedLayout">>): LearnerRoute[] {
  const numLearners = learners.length as keyof Seats;
  const focusIndex = _getFocusIndex({ learners });
  const others = learners.flatMap((_learner, index) => {
    return index === focusIndex ? [] : [index];
  });
  return [focusIndex, ...others].map((learnerIndex, step) => {
    return {
      learnerIndex,
      route: _getRoute({
        place: _getWaitingPlace({ learnerIndex, numLearners }),
        seat: SEATS[resolvedLayout][numLearners][step],
      }),
    };
  });
}
