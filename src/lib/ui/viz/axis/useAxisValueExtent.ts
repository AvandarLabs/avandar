import { useMemo } from "react";
import { doesAxisNeedValueExtent } from "@/lib/ui/viz/axis/doesAxisNeedValueExtent/doesAxisNeedValueExtent";
import { getValueExtentFromSeries } from "@/lib/ui/viz/axis/getValueExtentFromSeries/getValueExtentFromSeries";
import type { AxisStyle } from "$/models/vizs/ChartStyle.types";
import type { ValueExtent } from "@/lib/ui/viz/axis/getValueExtentFromSeries/getValueExtentFromSeries";
import type { UnknownDataFrame } from "@avandar/utils";

type UseAxisValueExtentOptions<K extends string> = {
  data: Readonly<UnknownDataFrame>;
  axisStyle: Readonly<AxisStyle> | undefined;
  series: ReadonlyArray<Readonly<Record<K, string>>>;
  seriesKey: K;
};

/**
 * The value extent for one axis, or `undefined` when the axis has no
 * setting that needs it.
 *
 * `seriesKey` identifies the series property containing the data-column key.
 */
export function useAxisValueExtent<K extends string>({
  data,
  axisStyle,
  series,
  seriesKey,
}: Readonly<UseAxisValueExtentOptions<K>>): ValueExtent | undefined {
  return useMemo(() => {
    if (!doesAxisNeedValueExtent(axisStyle)) {
      return undefined;
    }
    return getValueExtentFromSeries({
      data,
      series: series.map((seriesEntry) => {
        return { key: seriesEntry[seriesKey] };
      }),
    });
  }, [data, axisStyle, series, seriesKey]);
}
