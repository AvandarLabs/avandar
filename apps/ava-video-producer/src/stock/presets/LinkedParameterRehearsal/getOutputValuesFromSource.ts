import { evaluateAffineRule } from "./evaluateAffineRule";
import type { RestingValues } from "./getReadoutTextsFromValue";
import type { Input } from "./LinkedParameterRehearsal.schema";

/** What an output shows for a source value, and the values it rests on. */
export type OutputValues = { value: number; resting: RestingValues };

/** Follows an output's own rule from the source, now and at either rest. */
export function getOutputValuesFromSource({
  output: { multiplier, offset },
  source: { baseline, trial },
  value,
}: Readonly<{
  output: Input["outputs"][number];
  source: Input["source"];
  value: number;
}>): OutputValues {
  const [now, atBaseline, atTrial] = [value, baseline, trial].map((source) => {
    return evaluateAffineRule({ source, multiplier, offset });
  });
  return { value: now, resting: { baseline: atBaseline, trial: atTrial } };
}
