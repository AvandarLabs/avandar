import type { Input } from "./PredicatePushdownBoundary.schema";

/** The words of the condition, with its unit. */
export function getConditionText({
  predicate: { operator, threshold },
  metric: { unit },
}: Readonly<Pick<Input, "predicate" | "metric">>): string {
  return `${operator} ${threshold} ${unit}`;
}
