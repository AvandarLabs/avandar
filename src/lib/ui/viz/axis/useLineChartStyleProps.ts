import { useMemo } from "react";
import { getAxisRolesFromVizType } from "$/models/vizs/getAxisRolesFromVizType/getAxisRolesFromVizType";
import { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import { useValueAxisData } from "@/lib/ui/viz/axis/useValueAxisData";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { XYSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type {
  ApplyChartStyleOptions,
  ChartStyleProps,
} from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { UnknownDataFrame } from "@avandar/utils";

type UseLineChartStylePropsParams = {
  data: Readonly<UnknownDataFrame>;
  series: readonly XYSeries[];
  chartStyle: Readonly<ChartStyle> | undefined;
  baseXAxisProps: ApplyChartStyleOptions["baseXAxisProps"];
  xAxisLayoutProps: ApplyChartStyleOptions["xAxisLayoutProps"];
};

/** Returns the resolved axis style props for a line chart. */
export function useLineChartStyleProps({
  data,
  series,
  chartStyle,
  baseXAxisProps,
  xAxisLayoutProps,
}: Readonly<UseLineChartStylePropsParams>): ChartStyleProps {
  const yAxisData = useValueAxisData({ data, series, seriesKey: "key" });

  return useMemo(() => {
    return applyChartStyle({
      style: chartStyle,
      baseXAxisProps,
      xAxisLayoutProps,
      yAxisData,
      axisRoles: getAxisRolesFromVizType("line"),
    });
  }, [chartStyle, baseXAxisProps, xAxisLayoutProps, yAxisData]);
}
