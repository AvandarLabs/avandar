import type { StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{
  /** The points a route may turn at: first the start, then the end. */
  stops: readonly StagePoint[];

  /** What a straight step costs, or Infinity when something is in the way. */
  getStepCost: (step: Readonly<{ from: StagePoint; to: StagePoint }>) => number;
}>;

/** A route through some of the stops and what it costs in total. */
export type CarryRoute = Readonly<{
  points: readonly StagePoint[];
  cost: number;
}>;

type Search = Readonly<{
  /** The cheapest way found to each stop, one entry per stop. */
  routes: readonly CarryRoute[];
  settled: ReadonlySet<number>;
}>;

/** Finds the cheapest stop whose neighbors have not been looked at. */
function _getNextStop({ routes, settled }: Search): number {
  return routes.reduce((best, { cost }, index) => {
    const isBetter =
      !settled.has(index) &&
      cost < Infinity &&
      (best < 0 || cost < routes[best].cost);
    return isBetter ? index : best;
  }, -1);
}

/**
 * Finds the cheapest way from the first stop to the second through any of the
 * others. Returns undefined when no way is open.
 */
export function getShortestRoute({
  stops,
  getStepCost,
}: Options): CarryRoute | undefined {
  const [start] = stops;
  const initial: Search = {
    routes: stops.map((_stop, index) => {
      return index === 0
        ? { points: [start], cost: 0 }
        : { points: [], cost: Infinity };
    }),
    settled: new Set(),
  };
  const { routes } = stops.reduce<Search>((search) => {
    const nearest = _getNextStop(search);
    if (nearest < 0 || search.settled.has(1)) {
      return search;
    }
    const reached = search.routes[nearest];
    const from = stops[nearest];
    return {
      settled: new Set([...search.settled, nearest]),
      routes: search.routes.map((route, index) => {
        const to = stops[index];
        const least = reached.cost + Math.hypot(to.x - from.x, to.y - from.y);
        if (search.settled.has(index) || least >= route.cost) {
          return route;
        }
        const cost = reached.cost + getStepCost({ from, to });
        return cost < route.cost
          ? { points: [...reached.points, to], cost }
          : route;
      }),
    };
  }, initial);
  return routes[1].cost < Infinity ? routes[1] : undefined;
}
