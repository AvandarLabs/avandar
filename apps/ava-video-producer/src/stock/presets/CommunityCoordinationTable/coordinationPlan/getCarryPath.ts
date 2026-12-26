import { getPlaceObstacle } from "./carryObstacleHelpers";
import {
  getHindranceViews,
  type GetHindrances,
  type Hindrances,
  type Nuisance,
} from "./getHindranceViews";
import { getLiftedPath } from "./getLiftedPath";
import { getRodGrips, type PricedGrip } from "./getRodGrips";
import { getShortestRoute, type CarryRoute } from "./getShortestRoute";
import {
  getObstacleCorners,
  getWidenedObstacle,
} from "./obstacleCornerHelpers";
import { getObstacleSpan, isInsideObstacle } from "./obstacleSpanHelpers";
import type {
  CoordinationPlan,
  Obstacle,
  RodGrip,
  StagePoint,
} from "./coordinationPlan.types";

type Options = {
  /** The slot the marker is lifted from. */
  from: StagePoint;

  /** The slot reserved for it at the other place. */
  to: StagePoint;

  /** The centers of the markers that stay where they are. */
  standing: readonly StagePoint[];

  /** The centers of all places. */
  places: readonly StagePoint[];

  /** The centers of the places the marker has no business with. */
  otherPlaces: readonly StagePoint[];

  /** Which corner of every place is the marker's: -1 or 1 on each axis. */
  corner: StagePoint;
};

type CarryPath = Pick<CoordinationPlan, "carryPath" | "grip">;

/** A way to hold the marker that has room at both ends of the move. */
type SteadyGrip = PricedGrip & Readonly<{ hindrances: Hindrances }>;

/** A route for one way to hold the marker, and what it keeps clear of. */
type GrippedRoute = {
  grip: RodGrip;
  obstacles: readonly Obstacle[];
  route: CarryRoute;
};

type SearchOptions = {
  options: Options;
  grips: readonly PricedGrip[];
  getHindrances: GetHindrances;
};

/** The distances from an obstacle at which a route may turn. */
const TURN_ROOMS = [0.1, 7] as const;

/** The same for an area that a route may cross but had better not. */
const WIDE_TURN_ROOM = 1;

/** The room around an obstacle the marker would rather not use. */
const TIGHT_ROOM = 6;

/** What a turn costs, so a route with fewer turns wins over a jagged one. */
const TURN_COST = 2;

/** What each unit costs along which the marker covers another place. */
const PLACE_COST = 1.5;

/** How many ways to hold the marker are tried out at the most. */
const MOST_TRIES = 60;

/** How many routes are compared when something has to be crossed. */
const NUM_COMPARED = 4;

/** How many plans are remembered. */
const CACHE_LIMIT = 50;

/** The latest plans by what they were made from. */
const CACHE = new Map<string, CarryPath>();

/** Checks whether a point lies in any of some obstacles. */
function _isBlocked({
  point,
  obstacles,
}: Readonly<{
  point: StagePoint;
  obstacles: readonly Obstacle[];
}>): boolean {
  return obstacles.some((obstacle) => {
    return isInsideObstacle(point, obstacle);
  });
}

/** Lists the open points near the obstacles where a route may turn. */
function _getTurns({
  obstacles,
  nuisances,
}: Omit<Hindrances, "endObstacles">): readonly StagePoint[] {
  return [
    ...obstacles.flatMap((obstacle) => {
      return TURN_ROOMS.map((room) => {
        return getWidenedObstacle(obstacle, room);
      });
    }),
    ...nuisances.map(({ obstacle }) => {
      return getWidenedObstacle(obstacle, WIDE_TURN_ROOM);
    }),
  ]
    .flatMap(getObstacleCorners)
    .filter((point) => {
      return !_isBlocked({ point, obstacles });
    });
}

/** What a straight step costs, or Infinity when something is in the way. */
function _getStepCost({
  step,
  obstacles,
  nuisances,
}: Readonly<
  Omit<Hindrances, "endObstacles"> & {
    step: Readonly<{ from: StagePoint; to: StagePoint }>;
  }
>): number {
  const isBlocked = obstacles.some((obstacle) => {
    return getObstacleSpan({ ...step, obstacle }) > 0;
  });
  if (isBlocked) {
    return Infinity;
  }
  const length = Math.hypot(step.to.x - step.from.x, step.to.y - step.from.y);
  return nuisances.reduce((total, { obstacle, cost }) => {
    return total + cost * length * getObstacleSpan({ ...step, obstacle });
  }, length + TURN_COST);
}

/** Finds the cheapest route for one way to hold the marker, below a limit. */
function _getRouteForGrip({
  options: { from, to, otherPlaces },
  hindrances: { obstacles, nuisances },
  limit,
}: Readonly<{
  options: Options;
  hindrances: Hindrances;
  limit?: number;
}>): CarryRoute | undefined {
  const avoided: readonly Nuisance[] = [
    ...nuisances,
    ...otherPlaces.map((center) => {
      return { obstacle: getPlaceObstacle(center), cost: PLACE_COST };
    }),
  ];
  const priced: readonly Nuisance[] = [
    ...avoided,
    ...obstacles.map((obstacle) => {
      return { obstacle: getWidenedObstacle(obstacle, TIGHT_ROOM), cost: 1 };
    }),
  ];
  return getShortestRoute({
    stops: [from, to, ..._getTurns({ obstacles, nuisances: avoided })],
    limit,
    getStepCost: (step) => {
      return _getStepCost({ step, obstacles, nuisances: priced });
    },
  });
}

/** Lists the ways to hold the marker that have room where it stands. */
function _getSteadyGrips({
  options: { from, to },
  grips,
  getHindrances,
}: Readonly<SearchOptions>): readonly SteadyGrip[] {
  return grips.reduce<readonly SteadyGrip[]>((steady, priced) => {
    if (steady.length === MOST_TRIES) {
      return steady;
    }
    const hindrances = getHindrances(priced.grip);
    const obstacles = [...hindrances.obstacles, ...hindrances.endObstacles];
    const isSteady = [from, to].every((point) => {
      return !_isBlocked({ point, obstacles });
    });
    return isSteady ? [...steady, { ...priced, hindrances }] : steady;
  }, []);
}

/**
 * Finds the cheapest of the first few routes, going from the simplest way to
 * hold the marker to the others.
 */
function _getBestRoute({
  numCompared,
  ...search
}: Readonly<SearchOptions & Readonly<{ numCompared: number }>>):
  | GrippedRoute
  | undefined {
  const { options } = search;
  return _getSteadyGrips(search).reduce<{
    best?: GrippedRoute;
    numFound: number;
  }>(
    (found, { grip, price, hindrances }) => {
      if (found.numFound === numCompared) {
        return found;
      }
      const limit = (found.best?.route.cost ?? Infinity) - price;
      const route = _getRouteForGrip({ options, hindrances, limit });
      if (!route) {
        // Once there is a route, any other try is a comparison.
        return { ...found, numFound: found.numFound + (found.best ? 1 : 0) };
      }
      return {
        numFound: found.numFound + 1,
        best: {
          grip,
          obstacles: hindrances.obstacles,
          route: { ...route, cost: route.cost + price },
        },
      };
    },
    { numFound: 0 },
  ).best;
}

/** Plans the way of one marker and how it is held on it. */
function _planCarryPath(options: Readonly<Options>): CarryPath {
  const { from, to, otherPlaces } = options;
  const grips = getRodGrips(options);
  const best = getHindranceViews(options).reduce<GrippedRoute | undefined>(
    (found, getHindrances, index) => {
      // Without anything to cross, the simplest way to hold it is the best.
      const numCompared = index === 0 ? 1 : NUM_COMPARED;
      return (
        found ?? _getBestRoute({ options, grips, getHindrances, numCompared })
      );
    },
    undefined,
  );
  return best
    ? {
        carryPath: getLiftedPath({
          points: best.route.points,
          obstacles: best.obstacles,
          otherPlaces,
        }),
        grip: best.grip,
      }
    : { carryPath: [from, to], grip: grips[0].grip };
}

/**
 * Plans how the handler carries one marker between the standing ones. The rod
 * ends at the corner of the marker that sticks out of its place, so that only
 * the marker itself crosses the outline of a place. Where places or markers
 * stand too close together for that, the rod crosses as few outlines as it
 * can. When markers close off both slots from different sides, it passes behind
 * a standing marker, while the carried one still keeps clear.
 *
 * The latest plans are remembered, because a crowded one takes a while and a
 * preset that is drawn without a mounted tree asks again on every frame.
 */
export function getCarryPath(options: Readonly<Options>): CarryPath {
  const key = JSON.stringify(options);
  const known = CACHE.get(key);
  if (known) {
    return known;
  }
  const oldest = CACHE.keys().next();
  if (CACHE.size >= CACHE_LIMIT && !oldest.done) {
    CACHE.delete(oldest.value);
  }
  const planned = _planCarryPath(options);
  CACHE.set(key, planned);
  return planned;
}
