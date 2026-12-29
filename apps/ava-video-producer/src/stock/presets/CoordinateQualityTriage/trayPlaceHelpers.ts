import { KEY, TRAY } from "./triagePlaces.constants";
import type { Outcome } from "./getOutcomeFromRow";
import type { Point } from "./mapPlaces/mapPlaces.types";
import { valNotEq } from "@avandar/utils";

/** A reason to turn a row down, which has a tray of its own. */
export type Reason = Exclude<Outcome, "plotted">;

const REASONS: readonly Reason[] = ["missing", "nonNumeric", "range"];

/**
 * The reasons in the order of their trays: by the first row that needs each,
 * and the ones no row needs at the end.
 */
export function getTrayOrderFromOutcomes(
  outcomes: readonly Outcome[],
): Reason[] {
  const needed = outcomes.filter(valNotEq("plotted"));
  return [...new Set([...needed, ...REASONS])];
}

/**
 * The middle of each key in its tray, or undefined for a key on the map. Keys
 * come in from above, so a fifth one lies on top of the first four and does
 * not have to pass them.
 */
export function getTraySeatsFromOutcomes(
  outcomes: readonly Outcome[],
): Array<Point | undefined> {
  const order = getTrayOrderFromOutcomes(outcomes);
  return outcomes.map((outcome, index) => {
    if (outcome === "plotted") {
      return undefined;
    }
    const isSame = (other: Outcome): boolean => {
      return other === outcome;
    };
    const rank = outcomes.slice(0, index).filter(isSame).length;
    const numRows = Math.ceil(outcomes.filter(isSame).length / TRAY.keysInRow);
    const row = Math.floor(rank / TRAY.keysInRow);
    const left = TRAY.x + order.indexOf(outcome) * TRAY.pitch;
    return {
      x: left + TRAY.firstKey + (rank % TRAY.keysInRow) * KEY.pitch,
      y: TRAY.y + TRAY.height / 2 + ((numRows - 1) / 2 - row) * KEY.pitch,
    };
  });
}
