import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { getPointOnRoute } from "./getPointOnRoute";
import type { Outcome } from "./getOutcomeFromRow";
import type { RowPlan, TriageLayout } from "./getTriageLayoutFromInput";
import type { Point } from "./mapPlaces/mapPlaces.types";
import type { Reason } from "./trayPlaceHelpers";

/** A row on one frame. */
export type TriagedRow = RowPlan & {
  /** The value that decides about it is lit, and stays lit. */
  isLit: boolean;
  /** Its key is on its way or has arrived. */
  hasLeft: boolean;
  /** Its key lies in its seat and is counted. */
  hasLanded: boolean;
  /** The middle of its key. */
  key: Point;
};

/** Every row and tally on one frame. */
export type CoordinateTriage = {
  rows: TriagedRow[];
  trays: Reason[];
  tallies: Record<Outcome, number>;
};

/**
 * Where every key is on a frame, and what is counted by then. A key is counted
 * on the frame it comes to rest, whatever curve the theme's travel follows.
 */
export function makeCoordinateTriageFromInputAndFrame({
  layout: { rows: plans, trays },
  departures,
  easing,
  frame,
}: Readonly<{
  layout: TriageLayout;
  /** The frame each key leaves on. */
  departures: readonly number[];
  /** The theme's travel. */
  easing: (progress: number) => number;
  frame: number;
}>): CoordinateTriage {
  const rows = plans.map((plan, index) => {
    const { landsAt, lightsAt, route } = plan;
    const from = departures[index];
    const progress = getSteadyProgress({ frame, from, to: landsAt, easing });
    return {
      ...plan,
      isLit: frame >= lightsAt,
      hasLeft: frame >= from,
      hasLanded: frame >= landsAt,
      key: getPointOnRoute({ route, progress }),
    };
  });
  const getTally = (outcome: Outcome): number => {
    return rows.filter((row) => {
      return row.hasLanded && row.outcome === outcome;
    }).length;
  };
  return {
    rows,
    trays,
    tallies: {
      plotted: getTally("plotted"),
      missing: getTally("missing"),
      nonNumeric: getTally("nonNumeric"),
      range: getTally("range"),
    },
  };
}
