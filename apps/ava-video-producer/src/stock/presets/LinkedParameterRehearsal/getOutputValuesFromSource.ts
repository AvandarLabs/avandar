import { evaluateAffineRule } from "./evaluateAffineRule";
import { evaluateWrittenAffineRule } from "./evaluateWrittenAffineRule";
import type { RestingValues } from "./getReadoutTextsFromValue";
import type { Input } from "./LinkedParameterRehearsal.schema";

/** What an output shows for a source value, and the values it rests on. */
export type OutputValues = { value: number; resting: RestingValues };

/** An output's value where it rests, without the traces of binary numbers. */
function _getRestingValue({
  output: { multiplier, offset, min, max },
  source,
}: Readonly<{ output: Input["outputs"][number]; source: number }>): number {
  const rule = { source, multiplier, offset };
  const written = evaluateWrittenAffineRule(rule);
  // The input is accepted by its binary result, so only that one is sure to
  // lie on the ruler.
  return written >= min && written <= max ? written : evaluateAffineRule(rule);
}

/** Follows an output's own rule from the source, now and at either rest. */
export function getOutputValuesFromSource({
  output,
  source,
  value,
}: Readonly<{
  output: Input["outputs"][number];
  source: Input["source"];
  value: number;
}>): OutputValues {
  const { multiplier, offset } = output;
  const resting = {
    baseline: _getRestingValue({ output, source: source.baseline }),
    trial: _getRestingValue({ output, source: source.trial }),
  };
  if (value === source.baseline) {
    return { value: resting.baseline, resting };
  }
  return {
    value:
      value === source.trial
        ? resting.trial
        : evaluateAffineRule({ source: value, multiplier, offset }),
    resting,
  };
}
