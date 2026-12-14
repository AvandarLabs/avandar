import { match } from "ts-pattern";
import type { FilterOperator } from "@utils/filters/filters.ts";

/** Does value pass filters available to does value pass filters callers. */
export function doesValuePassFilters(
  value: unknown,
  operator: FilterOperator,
  targetValue: unknown,
): boolean {
  return match(operator)
    .with("eq", () => {
      return value === targetValue;
    })
    .with("in", () => {
      if (Array.isArray(targetValue)) {
        return targetValue.includes(value);
      }
      return false;
    })
    .with("is", () => {
      return value == null && targetValue == null;
    })
    .exhaustive();
}
