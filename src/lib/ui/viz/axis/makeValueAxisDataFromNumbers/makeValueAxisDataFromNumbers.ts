import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";

/**
 * Computes value-axis extent and whole-number metadata directly from a list of
 * plotted numeric coordinates, ignoring non-finite values. Use it when a chart
 * already filters its plotted points before rendering, such as scatter and
 * bubble charts.
 */
export function makeValueAxisDataFromNumbers(
  values: readonly number[],
): ValueAxisData {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) {
    return {
      extent: undefined,
      areValuesWhole: false,
      scale: "number",
    };
  }
  const extent = finite.reduce(
    (acc, value) => {
      return {
        min: Math.min(acc.min, value),
        max: Math.max(acc.max, value),
      };
    },
    { min: finite[0]!, max: finite[0]! },
  );
  return {
    extent,
    areValuesWhole: finite.every(Number.isInteger),
    scale: "number",
  };
}
