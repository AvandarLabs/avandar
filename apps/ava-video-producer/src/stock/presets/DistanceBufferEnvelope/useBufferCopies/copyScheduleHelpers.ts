import { getRoutePointFromProgress } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import { BUFFER_CUES } from "../bufferCues.constants";
import { COPY_RADIUS, type StagePoint } from "../bufferLayout.constants";

/** How long every copy travels, and the frame each of them leaves on. */
export type CopySchedule = { travel: number; starts: number[] };

/** The share of its way after which the next copy may follow. */
const FOLLOWING_SHARES = [0.35, 0.5, 0.75, 1];
/** Frames between two looks at how far the copies are apart. */
const LOOK = 0.25;
/** The least distance between two copies, a little more than touching. */
const APART = 2 * COPY_RADIUS + 1;
/** The sides of the stage are at most this long. Routes are normalized. */
const STAGE_SIZE = 960;

/** Where a copy is at some progress of its way. */
export function getPointOnRoute({
  route,
  progress,
}: Readonly<{
  route: readonly StagePoint[];
  progress: number;
}>): StagePoint {
  const { x, y } = getRoutePointFromProgress({
    points: route.map((point) => {
      return { x: point.x / STAGE_SIZE, y: point.y / STAGE_SIZE };
    }),
    progress,
  });
  return progress === 1
    ? route[route.length - 1]
    : { x: x * STAGE_SIZE, y: y * STAGE_SIZE };
}

function _makeSchedule({
  share,
  numCopies,
  longest,
}: Readonly<{
  share: number;
  numCopies: number;
  longest: number;
}>): CopySchedule {
  const numFrames = BUFFER_CUES.copiesLanded - BUFFER_CUES.copies;
  const getDelay = (travel: number): number => {
    return Math.ceil(share * travel);
  };
  const travel = Array.from({ length: Math.floor(longest) }, (_, index) => {
    return Math.floor(longest) - index;
  }).find((candidate) => {
    return (numCopies - 1) * getDelay(candidate) + candidate <= numFrames;
  })!;
  return {
    travel,
    starts: Array.from({ length: numCopies }, (_, rank) => {
      return BUFFER_CUES.copies + rank * getDelay(travel);
    }),
  };
}

/** Whether no two copies ever touch, from the first start to the last stop. */
function _isClear({
  schedule: { travel, starts },
  routes,
  getProgress,
}: Readonly<{
  schedule: CopySchedule;
  routes: ReadonlyArray<readonly StagePoint[]>;
  getProgress: (options: { frame: number; travel: number }) => number;
}>): boolean {
  const numLooks = travel / LOOK;
  const ways = routes.map((route) => {
    return Array.from({ length: numLooks + 1 }, (_, look) => {
      const progress = getProgress({ frame: look * LOOK, travel });
      return getPointOnRoute({ route, progress });
    });
  });
  return ways.every((way, rank) => {
    return ways.slice(rank + 1).every((laterWay, gap) => {
      const lead = (starts[rank + 1 + gap] - starts[rank]) / LOOK;
      return laterWay.every((later, look) => {
        const earlier = way[Math.min(numLooks, look + lead)];
        return Math.hypot(earlier.x - later.x, earlier.y - later.y) >= APART;
      });
    });
  });
}

/**
 * When the copies leave. The next one follows as soon as the theme's motion
 * leaves the way free, so that points in one place go one by one. At worst
 * each waits until the one before it has landed.
 */
export function getCopySchedule({
  routes,
  longest,
  getProgress,
}: Readonly<{
  routes: ReadonlyArray<readonly StagePoint[]>;
  /** The most frames a copy may take. */
  longest: number;
  getProgress: (options: { frame: number; travel: number }) => number;
}>): CopySchedule {
  const schedules = FOLLOWING_SHARES.map((share) => {
    return _makeSchedule({ share, numCopies: routes.length, longest });
  });
  return (
    schedules.find((schedule) => {
      return _isClear({ schedule, routes, getProgress });
    }) ?? schedules[schedules.length - 1]
  );
}
