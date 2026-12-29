import { propLte } from "@avandar/utils";
import { PUSHDOWN_CUES } from "./pushdownCues.constants";
import type { Input } from "./PredicatePushdownBoundary.schema";

type Row = Input["rows"][number];

/** One row that fits the condition, and when its copy lands. */
export type PushdownMatch = { row: Row; rowIndex: number; landing: number };

/** What the condition makes of the rows, and how far that has come. */
export type PushdownOutcome = {
  matches: PushdownMatch[];
  /** The rows that do not fit, once all rows are judged. */
  numStopped: number;
  /** The copies that landed so far. */
  numArrived: number;
};

/** Whether a row fits the condition. A value equal to the threshold does. */
export function isPushdownMatch({
  row,
  predicate: { operator, threshold },
}: Readonly<{ row: Row; predicate: Input["predicate"] }>): boolean {
  return operator === ">=" ? row.value >= threshold : row.value <= threshold;
}

/** The frame on which one of several rows is judged, from top to bottom. */
export function getJudgeCue({
  rowIndex,
  numRows,
}: Readonly<{ rowIndex: number; numRows: number }>): number {
  const { judge, judgeLast } = PUSHDOWN_CUES;
  return judge + Math.round(((judgeLast - judge) * rowIndex) / (numRows - 1));
}

/** The one outcome that rows, copies and counts are all drawn from. */
export function getPushdownOutcome({
  input: { rows, predicate },
  frame,
}: Readonly<{ input: Input; frame: number }>): PushdownOutcome {
  const { land, landLast, judged } = PUSHDOWN_CUES;
  const fitting = rows.flatMap((row, rowIndex) => {
    return isPushdownMatch({ row, predicate }) ? [{ row, rowIndex }] : [];
  });
  const matches = fitting.map((match, index) => {
    const share = index / Math.max(1, fitting.length - 1);
    return { ...match, landing: land + Math.round((landLast - land) * share) };
  });
  return {
    matches,
    numStopped: frame >= judged ? rows.length - matches.length : 0,
    numArrived: matches.filter(propLte("landing", frame)).length,
  };
}
