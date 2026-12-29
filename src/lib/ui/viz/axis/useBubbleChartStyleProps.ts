import { useMemo } from "react";
import { getAxisRolesFromVizType } from "$/models/vizs/getAxisRolesFromVizType/getAxisRolesFromVizType";
import { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import { useValueAxisData } from "@/lib/ui/viz/axis/useValueAxisData";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { BubbleSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { UnknownDataFrame } from "@avandar/utils";

/** Returns the resolved axis style props for a bubble chart. */
export function useBubbleChartStyleProps({
  data,
  series,
  chartStyle,
}: Readonly<{
  data: Readonly<UnknownDataFrame>;
  series: readonly BubbleSeries[];
  chartStyle: Readonly<ChartStyle> | undefined;
}>): ChartStyleProps {
  const xAxisData = useValueAxisData({ data, series, seriesKey: "xKey" });
  const yAxisData = useValueAxisData({ data, series, seriesKey: "key" });

  return useMemo(() => {
    return applyChartStyle({
      style: chartStyle,
      xAxisData,
      yAxisData,
      axisRoles: getAxisRolesFromVizType("bubble"),
    });
  }, [chartStyle, xAxisData, yAxisData]);
}
