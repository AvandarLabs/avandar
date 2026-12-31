import { useMemo } from "react";
import { makeValueAxisDataFromSeries } from "@/lib/ui/viz/axis/makeValueAxisDataFromSeries";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import type { UnknownDataFrame } from "@avandar/utils";

/**
 * Describes the values on one axis of a chart that never stacks, such as a
 * line, scatter, or bubble chart, so the axis can choose its ticks.
 *
 * `seriesKey` identifies the series property containing the data-column key.
 */
export function useValueAxisData<K extends string>({
  data,
  series,
  seriesKey,
}: Readonly<{
  data: Readonly<UnknownDataFrame>;
  series: ReadonlyArray<Readonly<Record<K, string>>>;
  seriesKey: K;
}>): ValueAxisData {
  return useMemo(() => {
    return makeValueAxisDataFromSeries({
      data,
      series: series.map((seriesEntry) => {
        return { key: seriesEntry[seriesKey] };
      }),
    });
  }, [data, series, seriesKey]);
}
