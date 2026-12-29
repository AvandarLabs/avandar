import { areSeriesValuesWhole } from "@/lib/ui/viz/axis/areSeriesValuesWhole/areSeriesValuesWhole";
import { getValueExtentFromSeries } from "@/lib/ui/viz/axis/getValueExtentFromSeries/getValueExtentFromSeries";
import type { ExtentSeries } from "@/lib/ui/viz/axis/getValueExtentFromSeries/getValueExtentFromSeries";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import type { UnknownDataFrame } from "@avandar/utils";

/** The value axis of a 100% stacked chart, whatever its data holds. */
export const PERCENT_VALUE_AXIS_DATA: ValueAxisData = {
  extent: { min: 0, max: 1 },
  areValuesWhole: false,
  scale: "percent",
};

/**
 * Describes the values the given series draw on one axis, so the axis can
 * choose its ticks. Series that share a `stackId` count as their row total.
 */
export function makeValueAxisDataFromSeries({
  data,
  series,
}: Readonly<{
  data: Readonly<UnknownDataFrame>;
  series: readonly ExtentSeries[];
}>): ValueAxisData {
  return {
    extent: getValueExtentFromSeries({ data, series }),
    areValuesWhole: areSeriesValuesWhole({ data, series }),
    scale: "number",
    isStacked: series.some((seriesConfig) => {
      return seriesConfig.stackId !== undefined;
    }),
  };
}
