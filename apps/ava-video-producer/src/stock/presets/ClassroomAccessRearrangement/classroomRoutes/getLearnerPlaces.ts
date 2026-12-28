import { FLOOR } from "../classroomRoom.constants";
import { getPointOnRoute, getRouteLength } from "./classroomRouteHelpers";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { Route } from "./classroomRouteHelpers";
import type { LearnerRoute } from "./getLearnerRoutes";

/** A learner's walk, measured in how far the whole group has moved on. */
type Walk = LearnerRoute & {
  /** Where the group is when the learner sets out. */
  start: number;
  /** Where the group is when the learner has arrived. */
  end: number;
};

/** The units a learner takes to get going and to come to rest. */
const START_RAMP = 16;
const STOP_RAMP = 40;
/**
 * From one learner to the next at the entrance. A small group can afford more
 * room, so that it does not rush in.
 */
const HEADWAY = { least: 88, perMissingLearner: 12, mostLearners: 6 };
/** What a theme's stagger may add before a large group has to hurry. */
const MOST_STAGGER = 8;

/** How far into a route the entrance of the floor is. */
function _getEntranceDistance({ steps, distances }: Route): number {
  const firstInside = steps.findIndex(({ y }) => {
    return y >= FLOOR.top;
  });
  const [outside, inside] = [steps[firstInside - 1], steps[firstInside]];
  const [reached, reachedInside] = [
    distances[firstInside - 1],
    distances[firstInside],
  ];
  const share = (FLOOR.top - outside.y) / (inside.y - outside.y);
  return reached + share * (reachedInside - reached);
}

/**
 * The learners pass the entrance one after another, all at one distance from
 * the next. As every one of them moves with the group, that distance holds
 * whatever a theme does to the pace. The first one also sets out first, so the
 * others wait a little longer where their ways to the entrance are longer.
 */
function _getWalks({
  routes,
  stagger,
}: Readonly<{ routes: readonly LearnerRoute[]; stagger: number }>): Walk[] {
  const { least, perMissingLearner, mostLearners } = HEADWAY;
  const headway =
    least +
    (mostLearners - routes.length) * perMissingLearner +
    Math.min(stagger || 0, MOST_STAGGER);
  const starts = routes.map(({ route }, step) => {
    return step * headway - _getEntranceDistance(route) - START_RAMP;
  });
  const [first, ...others] = starts;
  const wait = Math.max(0, first + START_RAMP - Math.min(...others));
  return routes.map((learnerRoute, step) => {
    const start = starts[step] + (step === 0 ? 0 : wait);
    const length = getRouteLength(learnerRoute.route);
    const end = start + length + START_RAMP + STOP_RAMP;
    return { ...learnerRoute, start, end };
  });
}

/** How far a learner has walked: from rest, at a steady pace, to rest. */
function _getWalkedDistance({
  route,
  sinceStart,
  untilEnd,
}: Readonly<{ route: Route; sinceStart: number; untilEnd: number }>): number {
  const length = getRouteLength(route);
  if (sinceStart <= 0) {
    return 0;
  }
  if (untilEnd <= 0) {
    return length;
  }
  if (sinceStart < 2 * START_RAMP) {
    return sinceStart ** 2 / (4 * START_RAMP);
  }
  return untilEnd < 2 * STOP_RAMP
    ? length - untilEnd ** 2 / (4 * STOP_RAMP)
    : sinceStart - START_RAMP;
}

/** Where a learner is, and whether they are on their way. */
export type LearnerPlace = Point & { isMoving: boolean };

/** The place of every learner, in the order of the roster. */
export function getLearnerPlaces({
  routes,
  stagger,
  progress,
}: Readonly<{
  /** The routes in the order the learners set out. */
  routes: readonly LearnerRoute[];
  /** The theme's own distance from one to the next, in frames. */
  stagger: number;
  /** How far the group is, from 0 before the first sets out to 1. */
  progress: number;
}>): LearnerPlace[] {
  const walks = _getWalks({ routes, stagger });
  const from = Math.min(
    ...walks.map(({ start }) => {
      return start;
    }),
  );
  const to = Math.max(
    ...walks.map(({ end }) => {
      return end;
    }),
  );
  const advance = from + (to - from) * progress;
  return [...walks]
    .sort((one, other) => {
      return one.learnerIndex - other.learnerIndex;
    })
    .map(({ route, start, end }) => {
      const distance = _getWalkedDistance({
        route,
        sinceStart: advance - start,
        untilEnd: end - advance,
      });
      return {
        ...getPointOnRoute({ route, distance }),
        isMoving: distance > 0 && distance < getRouteLength(route),
      };
    });
}
