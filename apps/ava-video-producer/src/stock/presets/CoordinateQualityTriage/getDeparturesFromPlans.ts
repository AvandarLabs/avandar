import { prop } from "@avandar/utils";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { getPointOnRoute } from "./getPointOnRoute";
import { KEY } from "./triagePlaces.constants";
import type { RowPlan } from "./getTriageLayoutFromInput";
import type { Point } from "./mapPlaces/mapPlaces.types";

type EasingFunction = (progress: number) => number;
/** A key on its way: where it goes, and from when to when. */
type Trip = Pick<RowPlan, "route" | "landsAt"> & { from: number };

/** Keys whose middles are this far apart have a gap between them. */
const LEAST_GAP = 2 * KEY.radius + 1;
/** How much later a key tries to leave each time its way is not clear. */
const WAIT = 0.5;
/** The parts of a frame that a way is checked at. */
const CHECK = 0.25;
/** A key always has this long for its way. */
const LEAST_FRAMES = 8;
/** Places along the theme's curve that are looked up instead of worked out. */
const NUM_PLACES = 64;

/** The theme's travel as a table, since many moments are looked at. */
function _getProgressFromTable(easing: EasingFunction): EasingFunction {
  const table = Array.from({ length: NUM_PLACES + 1 }, (_, frame) => {
    return getSteadyProgress({ frame, from: 0, to: NUM_PLACES, easing });
  });
  return (share) => {
    const place = Math.max(0, Math.min(1, share)) * NUM_PLACES;
    const before = Math.min(NUM_PLACES - 1, Math.floor(place));
    const step = table[before + 1] - table[before];
    return table[before] + step * (place - before);
  };
}

/** How close two keys come while both are on their way. */
function _getGapBetweenTrips({
  trip,
  other,
  getProgress,
}: Readonly<{
  trip: Trip;
  other: Trip;
  getProgress: EasingFunction;
}>): number {
  const from = Math.max(trip.from, other.from);
  const to = Math.min(trip.landsAt, other.landsAt);
  const getPoint = ({
    route,
    frame,
    ...span
  }: Trip & { frame: number }): Point => {
    const share = (frame - span.from) / (span.landsAt - span.from);
    return getPointOnRoute({ route, progress: getProgress(share) });
  };
  const numChecks = Math.max(0, Math.floor((to - from) / CHECK) + 1);
  const gaps = Array.from({ length: numChecks }, (_, check) => {
    const frame = from + check * CHECK;
    const [one, two] = [trip, other].map((moving) => {
      return getPoint({ ...moving, frame });
    });
    return Math.hypot(one.x - two.x, one.y - two.y);
  });
  return Math.min(Infinity, ...gaps);
}

/**
 * The frame on which each key leaves its row. A key waits until it can go all
 * the way without running into one that left before it. How long that takes
 * depends on the theme's curve.
 */
export function getDeparturesFromPlans({
  plans,
  easing,
}: Readonly<{
  plans: readonly RowPlan[];
  easing: EasingFunction;
}>): number[] {
  const getProgress = _getProgressFromTable(easing);
  const trips = plans.reduce<Trip[]>((earlier, plan) => {
    const { route, landsAt, leavesAt } = plan;
    const numWaits = (landsAt - LEAST_FRAMES - leavesAt) / WAIT;
    const options = Array.from({ length: numWaits + 1 }, (_, wait) => {
      return { route, landsAt, from: leavesAt + wait * WAIT };
    });
    const getGap = (trip: Trip): number => {
      return Math.min(
        Infinity,
        ...earlier.map((other) => {
          return _getGapBetweenTrips({ trip, other, getProgress });
        }),
      );
    };
    const free = options.find((trip) => {
      return getGap(trip) >= LEAST_GAP;
    });
    const widest = (): Trip => {
      return options.reduce((best, trip) => {
        return getGap(trip) > getGap(best) ? trip : best;
      });
    };
    return [...earlier, free ?? widest()];
  }, []);
  return trips.map(prop("from"));
}
