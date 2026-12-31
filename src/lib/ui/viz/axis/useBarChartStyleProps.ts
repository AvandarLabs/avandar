import { useMemo } from "react";
import { getAxisRolesFromVizType } from "$/models/vizs/getAxisRolesFromVizType/getAxisRolesFromVizType";
import { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import { applySharedStackId } from "@/lib/ui/viz/axis/applySharedStackId/applySharedStackId";
import {
  makeValueAxisDataFromSeries,
  PERCENT_VALUE_AXIS_DATA,
} from "@/lib/ui/viz/axis/makeValueAxisDataFromSeries";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { XYSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type {
  ApplyChartStyleOptions,
  ChartStyleProps,
} from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import type { UnknownDataFrame } from "@avandar/utils";

function _makeBarValueAxisData({
  data,
  series,
  layout,
  allBars,
}: Readonly<{
  data: Readonly<UnknownDataFrame>;
  series: readonly XYSeries[];
  layout: "group" | "stack" | "percent";
  allBars: boolean;
}>): ValueAxisData {
  if (allBars && layout === "percent") {
    return PERCENT_VALUE_AXIS_DATA;
  }
  return makeValueAxisDataFromSeries({
    data,
    series: applySharedStackId({
      series: series.map((seriesConfig) => {
        return {
          key: seriesConfig.key,
          stackId: "stackId" in seriesConfig ? seriesConfig.stackId : undefined,
        };
      }),
      sharedStackId: allBars && layout === "stack" ? "stack" : undefined,
    }),
  });
}

type UseBarChartStylePropsParams = {
  data: Readonly<UnknownDataFrame>;
  series: readonly XYSeries[];
  chartStyle: Readonly<ChartStyle> | undefined;
  baseXAxisProps: ApplyChartStyleOptions["baseXAxisProps"];
  xAxisLayoutProps: ApplyChartStyleOptions["xAxisLayoutProps"];
  layout: "group" | "stack" | "percent";
  allBars: boolean;
};

/** Returns the resolved axis style props for a bar chart. */
export function useBarChartStyleProps({
  data,
  series,
  chartStyle,
  baseXAxisProps,
  xAxisLayoutProps,
  layout,
  allBars,
}: Readonly<UseBarChartStylePropsParams>): ChartStyleProps {
  const yAxisData = useMemo(() => {
    return _makeBarValueAxisData({ data, series, layout, allBars });
  }, [data, series, layout, allBars]);

  return useMemo(() => {
    return applyChartStyle({
      style: chartStyle,
      baseXAxisProps,
      xAxisLayoutProps,
      yAxisData,
      axisRoles: getAxisRolesFromVizType("bar"),
    });
  }, [chartStyle, baseXAxisProps, xAxisLayoutProps, yAxisData]);
}
