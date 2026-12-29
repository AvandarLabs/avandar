import { HEADINGS, RULE_SIDE, TURN } from "./rehearsalLayout.constants";
import type { Row } from "./getRowsFromInput";

/** A stretch of a coupling's way down that is left out. */
export type CouplingGap = {
  /** Where the line stops. */
  top: number;
  /** Where it goes on. */
  bottom: number;
};

/**
 * The room of a rule's letters over and under its baseline, with some for a
 * hand-drawn line that runs past its end.
 */
const ROOM = { above: 14, below: 6 };

/**
 * Where the coupling of an output opens for the rules of the outputs over
 * it, so that none of its line is under their letters. Rules that are hidden
 * or end before the coupling open nothing.
 */
export function getCouplingGapsFromRows({
  rows,
  index,
}: Readonly<{
  /** The source's row and those of the outputs, from the top. */
  rows: readonly Row[];
  /** The output, counted without the source. */
  index: number;
}>): CouplingGap[] {
  const x = TURN.x - index * TURN.step;
  return rows.slice(1, index + 1).flatMap(({ y, rule }) => {
    if (!rule || HEADINGS.x + rule.place.width + RULE_SIDE <= x) {
      return [];
    }
    const baseline = y + rule.place.dy;
    return [{ top: baseline - ROOM.above, bottom: baseline + ROOM.below }];
  });
}
