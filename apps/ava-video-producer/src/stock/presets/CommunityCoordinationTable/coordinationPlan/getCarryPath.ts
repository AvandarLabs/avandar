import {
  getMarkerObstacles,
  getPlaceObstacle,
  getRodObstacles,
} from "./getCarryObstacles";
import { getObstacleCorners, getWidenedObstacle } from "./getObstacleCorners";
import { getObstacleSpan, isInsideObstacle } from "./getObstacleSpan";
import { getShortestRoute } from "./getShortestRoute";
import { getEvenPath, getRoundedRoute } from "./getSmoothPath";
import type {
  CoordinationPlan,
  Obstacle,
  RodGrip,
  StagePoint,
} from "./coordinationPlan.types";
import type { CarryRoute } from "./getShortestRoute";

type Options = Readonly<{
  /** The slot the marker is lifted from. */
  from: StagePoint;

  /** The slot reserved for it at the other place. */
  to: StagePoint;

  /** The centers of the markers that stay where they are. */
  standing: readonly StagePoint[];

  /** The centers of the places the marker has no business with. */
  otherPlaces: readonly StagePoint[];

  /** Which side of the marker has no neighbor at any place. */
  openSide: -1 | 1;
}>;

type CarryPath = Pick<CoordinationPlan, "carryPath" | "grip">;

type SearchOptions = Readonly<
  Omit<Options, "openSide"> & {
    /** Whether the rod may be hidden where it meets a standing marker. */
    mayRodPassBehind: boolean;
  }
>;

/** An area the marker may cross, and what each unit inside it costs. */
type Nuisance = Readonly<{ obstacle: Obstacle; cost: number }>;

type GrippedRoute = Readonly<{
  grip: RodGrip;
  obstacles: readonly Obstacle[];
  route: CarryRoute;
}>;

/** The distances from an obstacle at which a route may turn. */
const TURN_ROOMS = [0.01, 7, 14] as const;

/** The room around an obstacle the marker would rather not use. */
const TIGHT_ROOM = 6;

/** What a turn costs, so a route with fewer turns wins over a jagged one. */
const TURN_COST = 2;

/** What a less natural grip costs against the one before it. */
const GRIP_COST = 12;

/** What each unit costs along which the rod is behind a standing marker. */
const BEHIND_COST = 4;

/** What each unit costs along which the marker covers another place. */
const PLACE_COST = 1.5;

/** How the rod may lean when an upright one has no way through. */
const ROD_LEANS = [0.12, 0.25, 0.4] as const;

/** How far a bracket holds the marker away from the rod, shortest first. */
const BRACKET_REACHES = [18, 26, 36] as const;

/** Where each turn may start to round, from the softest to a sharp one. */
const TURN_CUTS = [28, 18, 10, 5, 0] as const;

/** How far the marker rises over its route, highest first. */
const LIFT_HEIGHTS = [24, 18, 12, 6] as const;

/** Which shares of the route stay level before and after the rise. */
const LEVEL_SHARES = [0, 0.2, 0.35] as const;

/** Lists the grips that hold the marker from one of its sides. */
function _getSideGrips({
  openSide,
  reaches,
}: Readonly<{
  openSide: -1 | 1;
  reaches: readonly number[];
}>): readonly RodGrip[] {
  return reaches.flatMap((reach) => {
    return [openSide * reach, -openSide * reach].map((x) => {
      return { x, y: 0, lean: 0 };
    });
  });
}

/** Lists every way the rods of some upright grips may lean. */
function _getLeaningGrips({
  openSide,
  grips,
}: Readonly<{
  openSide: -1 | 1;
  grips: readonly RodGrip[];
}>): readonly RodGrip[] {
  return ROD_LEANS.flatMap((size) => {
    return [openSide * size, -openSide * size].flatMap((lean) => {
      return grips.map((grip) => {
        return { ...grip, lean };
      });
    });
  });
}

/** Lists the grips of an upright rod: below the marker, then at its sides. */
function _getUprightGrips(openSide: -1 | 1): readonly RodGrip[] {
  return [
    { x: 0, y: 13, lean: 0 },
    ..._getSideGrips({ openSide, reaches: [11.5] }),
  ];
}

/** Lists the open points near the obstacles where a route may turn. */
function _getTurns({
  obstacles,
  places,
}: Readonly<
  Record<"obstacles" | "places", readonly Obstacle[]>
>): readonly StagePoint[] {
  return [...obstacles, ...places]
    .flatMap((obstacle) => {
      return TURN_ROOMS.flatMap((room) => {
        return getObstacleCorners(getWidenedObstacle(obstacle, room));
      });
    })
    .filter((point) => {
      return !obstacles.some((obstacle) => {
        return isInsideObstacle(point, obstacle);
      });
    });
}

/** What a straight step costs, or Infinity when something is in the way. */
function _getStepCost({
  step,
  obstacles,
  nuisances,
}: Readonly<{
  step: Readonly<{ from: StagePoint; to: StagePoint }>;
  obstacles: readonly Obstacle[];
  nuisances: readonly Nuisance[];
}>): number {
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

/** Finds the cheapest route for one way of holding the marker. */
function _getRouteForGrip({
  from,
  to,
  standing,
  otherPlaces,
  mayRodPassBehind,
  grip,
}: Readonly<SearchOptions & { grip: RodGrip }>): Readonly<{
  obstacles: readonly Obstacle[];
  route: CarryRoute | undefined;
}> {
  const rodObstacles = getRodObstacles({ standing, grip });
  const obstacles = [
    ...getMarkerObstacles(standing),
    ...(mayRodPassBehind ? [] : rodObstacles),
  ];
  const places = otherPlaces.map(getPlaceObstacle);
  const nuisances: readonly Nuisance[] = [
    ...obstacles.map((obstacle) => {
      return { obstacle: getWidenedObstacle(obstacle, TIGHT_ROOM), cost: 1 };
    }),
    ...places.map((obstacle) => {
      return { obstacle, cost: PLACE_COST };
    }),
    ...rodObstacles.map((obstacle) => {
      return { obstacle, cost: BEHIND_COST };
    }),
  ];
  const route = getShortestRoute({
    stops: [from, to, ..._getTurns({ obstacles, places })],
    getStepCost: (step) => {
      return _getStepCost({ step, obstacles, nuisances });
    },
  });
  return { obstacles, route };
}

/** Finds the best of several ways to hold the marker, if any gets through. */
function _getBestRoute({
  grips,
  ...options
}: Readonly<SearchOptions & { grips: readonly RodGrip[] }>):
  | GrippedRoute
  | undefined {
  return grips
    .flatMap((grip, index) => {
      const { obstacles, route } = _getRouteForGrip({ ...options, grip });
      return route
        ? [
            {
              grip,
              obstacles,
              route: { ...route, cost: route.cost + index * GRIP_COST },
            },
          ]
        : [];
    })
    .reduce<GrippedRoute | undefined>((best, found) => {
      return best && best.route.cost <= found.route.cost ? best : found;
    }, undefined);
}

/** Eases a share between 0 and 1, holding outside that range. */
function _getEased(share: number): number {
  const t = Math.min(1, Math.max(0, share));
  return t * t * (3 - 2 * t);
}

/** Raises the middle of a path, as a hand lifts something over a table. */
function _getRaisedPath({
  path,
  height,
  before,
  after,
}: Readonly<{
  path: readonly StagePoint[];
  height: number;
  before: number;
  after: number;
}>): readonly StagePoint[] {
  return getEvenPath(
    path.map((point, index) => {
      const share = index / (path.length - 1);
      const rise =
        _getEased((share - before) / 0.3) *
        _getEased((1 - after - share) / 0.3);
      return { x: point.x, y: point.y - height * rise };
    }),
  );
}

/** Rounds and raises a route as far as the obstacles leave room for. */
function _getPathFromRoute({
  route,
  obstacles,
}: GrippedRoute): readonly StagePoint[] {
  const isClear = (path: readonly StagePoint[]) => {
    return !path.some((point) => {
      return obstacles.some((obstacle) => {
        return isInsideObstacle(point, obstacle);
      });
    });
  };
  const rounded = TURN_CUTS.map((cut) => {
    return getEvenPath(getRoundedRoute(route.points, cut));
  });
  const level = rounded.find(isClear) ?? rounded[rounded.length - 1];
  const raised = LIFT_HEIGHTS.flatMap((height) => {
    return LEVEL_SHARES.flatMap((before) => {
      return LEVEL_SHARES.map((after) => {
        return { height, before, after };
      });
    });
  }).find((lift) => {
    return isClear(_getRaisedPath({ path: level, ...lift }));
  });
  return raised ? _getRaisedPath({ path: level, ...raised }) : level;
}

/**
 * Plans how the handler carries one marker between the standing ones. An
 * upright rod comes first, then one that leans or has a bracket. When markers
 * close off both slots from different sides, no rod gets through: it then
 * passes behind a standing marker, while the carried one still keeps clear.
 */
export function getCarryPath({ openSide, ...options }: Options): CarryPath {
  const upright = _getUprightGrips(openSide);
  const special = [
    ..._getLeaningGrips({ openSide, grips: upright }),
    ..._getSideGrips({ openSide, reaches: BRACKET_REACHES }),
  ];
  const best =
    _getBestRoute({ ...options, grips: upright, mayRodPassBehind: false }) ??
    _getBestRoute({ ...options, grips: special, mayRodPassBehind: false }) ??
    _getBestRoute({ ...options, grips: upright, mayRodPassBehind: true });
  return best
    ? { carryPath: _getPathFromRoute(best), grip: best.grip }
    : { carryPath: [options.from, options.to], grip: upright[0] };
}
