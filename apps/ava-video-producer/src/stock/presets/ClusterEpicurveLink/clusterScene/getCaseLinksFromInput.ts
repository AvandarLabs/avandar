import {
  CLUSTER_CUES,
  LONG_STEP,
  MOST_SINGLE_LINKS,
  SHORT_STEP,
} from "../clusterCues.constants";
import type { Input } from "../ClusterEpicurveLink.schema";

/** When one investigated case is found on the map and in the chart. */
export type CaseLink = {
  id: string;
  /** Its place in the list of all cases. */
  index: number;
  /** The frame its pin and its block answer on. */
  cue: number;
  /** The frame the next step begins on. */
  end: number;
};

/** The most steps that leave each of them the longer time. */
const MOST_LONG_STEPS = 3;

/**
 * The investigated cases in the order of all cases. Up to four of them are
 * found one after the other, more of them in pairs.
 */
export function getCaseLinksFromInput({
  cases,
  investigationCaseIds,
}: Readonly<Pick<Input, "cases" | "investigationCaseIds">>): CaseLink[] {
  const chosen = new Set(investigationCaseIds);
  const size = chosen.size > MOST_SINGLE_LINKS ? 2 : 1;
  const numSteps = Math.ceil(chosen.size / size);
  const step = numSteps > MOST_LONG_STEPS ? SHORT_STEP : LONG_STEP;
  return cases
    .flatMap(({ id }, index) => {
      return chosen.has(id) ? [{ id, index }] : [];
    })
    .map((record, order) => {
      const cue = CLUSTER_CUES.firstLink + Math.floor(order / size) * step;
      return { ...record, cue, end: cue + step };
    });
}
