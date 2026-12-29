import { useMemo } from "react";
import { getAxisRolesFromVizType } from "$/models/vizs/getAxisRolesFromVizType/getAxisRolesFromVizType";
import { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import { useValueAxisData } from "@/lib/ui/viz/axis/useValueAxisData";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { ScatterSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { UnknownDataFrame } from "@avandar/utils";

/** Returns the resolved axis style props for a scatter chart. */
export function useScatterChartStyleProps({
  data,
  series,
  chartStyle,
}: Readonly<{
  data: Readonly<UnknownDataFrame>;
  series: readonly ScatterSeries[];
  chartStyle: Readonly<ChartStyle> | undefined;
}>): ChartStyleProps {
  const xAxisData = useValueAxisData({ data, series, seriesKey: "xKey" });
  const yAxisData = useValueAxisData({ data, series, seriesKey: "key" });

  return useMemo(() => {
    return applyChartStyle({
      style: chartStyle,
      xAxisData,
      yAxisData,
      axisRoles: getAxisRolesFromVizType("scatter"),
    });
  }, [chartStyle, xAxisData, yAxisData]);
}
