import { isNonNullish, prop } from "@avandar/utils";
import { match } from "ts-pattern";
import type { Input } from "./GroupedValuePicker.schema";

/**
 * The decimals a sum keeps. The values are at most 100, so everything after
 * these is noise from adding them in binary.
 */
const SUM_DECIMALS = 12;

/** Preserves exact frequency counts and the numeric-then-null tie break. */
function _getMostFrequentPickerValue({
  values,
  numeric,
  matchedInput,
}: Readonly<{
  values: ReadonlyArray<number | null>;
  numeric: readonly number[];
  matchedInput: Input;
}>): number | null {
  const candidates = [
    ...new Set(
      matchedInput.nullPolicy === "include-in-mode" ? values : numeric,
    ),
  ];
  return candidates.sort((first, second) => {
    const countDifference =
      values.filter((value) => {
        return value === second;
      }).length -
      values.filter((value) => {
        return value === first;
      }).length;
    return (
      countDifference ||
      (first === null ? 1 : second === null ? -1 : first - second)
    );
  })[0];
}

/**
 * The result of an input's rule, for the picture and for any text that repeats
 * it. A mean is not rounded, a sum is free of binary noise, and any other rule
 * returns a value or a count as it is. Null when the value is missing.
 */
export function getPickedValueFromInput(input: Readonly<Input>): number | null {
  const values = input.observations.map(prop("value"));
  const numeric = values.filter(isNonNullish);
  const sum = numeric.reduce((total, value) => {
    return total + value;
  }, 0);
  return match(input)
    .with({ rule: "first" }, () => {
      return values[0];
    })
    .with({ rule: "sum" }, () => {
      return Number(sum.toFixed(SUM_DECIMALS));
    })
    .with({ rule: "mean" }, () => {
      return sum / numeric.length;
    })
    .with({ rule: "min" }, () => {
      return Math.min(...numeric);
    })
    .with({ rule: "max" }, () => {
      return Math.max(...numeric);
    })
    .with({ rule: "count" }, () => {
      return numeric.length;
    })
    .with({ rule: "most-frequent" }, (matchedInput) => {
      return _getMostFrequentPickerValue({ values, numeric, matchedInput });
    })
    .exhaustive();
}
