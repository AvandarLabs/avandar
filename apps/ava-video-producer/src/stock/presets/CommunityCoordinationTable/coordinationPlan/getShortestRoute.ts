import type { StagePoint } from "./coordinationPlan.types";

/** A route through some of the stops and what it costs in total. */
export type CarryRoute = {
  points: readonly StagePoint[];
  cost: number;
};

type Search = {
  /** The cheapest way found to each stop, one entry per stop. */
  routes: readonly CarryRoute[];
  settled: ReadonlySet<number>;
};

/** Measures the straight way between two stops, the least a step can cost. */
function _getDistance({
  from,
  to,
}: Readonly<Record<"from" | "to", StagePoint>>): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** Finds the open stop on what may still become the cheapest way of all. */
function _getNextStop({
  routes,
  settled,
  remaining,
}: Readonly<Search & Readonly<{ remaining: readonly number[] }>>): number {
  const getLeast = (index: number): number => {
    return routes[index].cost + remaining[index];
  };
  return routes.reduce((best, { cost }, index) => {
    const isBetter =
      !settled.has(index) &&
      cost < Infinity &&
      (best < 0 || getLeast(index) < getLeast(best));
    return isBetter ? index : best;
  }, -1);
}

/** The search before its first step: only the start is reached, for free. */
function _getFirstSearch(stops: readonly StagePoint[]): Search {
  return {
    routes: stops.map((stop, index) => {
      return index === 0
        ? { points: [stop], cost: 0 }
        : { points: [], cost: Infinity };
    }),
    settled: new Set(),
  };
}

/**
 * Finds the cheapest way from the first stop to the second through any of the
 * others. Returns undefined when no way is open, or none below the limit.
 */
export function getShortestRoute({
  stops,
  getStepCost,
  limit = Infinity,
}: Readonly<{
  /** The points a route may turn at: first the start, then the end. */
  stops: readonly StagePoint[];

  /** What a straight step costs, or Infinity when something is in the way. */
  getStepCost: (step: Readonly<{ from: StagePoint; to: StagePoint }>) => number;

  /** The cost from which on a route is of no use. */
  limit?: number;
}>): CarryRoute | undefined {
  const goal = stops[1];
  const remaining = stops.map((stop) => {
    return _getDistance({ from: stop, to: goal });
  });
  const { routes } = stops.reduce<Search>((search) => {
    const nearest = search.settled.has(1)
      ? -1
      : _getNextStop({ ...search, remaining });
    if (nearest < 0) {
      return search;
    }
    const reached = search.routes[nearest];
    const from = stops[nearest];
    return {
      settled: new Set([...search.settled, nearest]),
      routes: search.routes.map((route, index) => {
        const to = stops[index];
        const least = reached.cost + _getDistance({ from, to });
        const isHopeless =
          least >= route.cost || least + remaining[index] >= limit;
        if (search.settled.has(index) || isHopeless) {
          return route;
        }
        const cost = reached.cost + getStepCost({ from, to });
        return cost < route.cost
          ? { points: [...reached.points, to], cost }
          : route;
      }),
    };
  }, _getFirstSearch(stops));
  return routes[1].cost < limit ? routes[1] : undefined;
}
