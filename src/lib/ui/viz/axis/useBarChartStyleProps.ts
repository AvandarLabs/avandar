import { useMemo } from "react";
import { getAxisRolesFromVizType } from "$/models/vizs/getAxisRolesFromVizType/getAxisRolesFromVizType";
import { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import { applySharedStackId } from "@/lib/ui/viz/axis/applySharedStackId/applySharedStackId";
import { doesAxisNeedValueExtent } from "@/lib/ui/viz/axis/doesAxisNeedValueExtent/doesAxisNeedValueExtent";
import { getValueExtentFromSeries } from "@/lib/ui/viz/axis/getValueExtentFromSeries/getValueExtentFromSeries";
import { useXTickLabels } from "@/lib/ui/viz/axis/useXTickLabels";
import type { AxisStyle, ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { XYSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type {
  ApplyChartStyleOptions,
  ChartStyleProps,
} from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { ValueExtent } from "@/lib/ui/viz/axis/getValueExtentFromSeries/getValueExtentFromSeries";
import type { UnknownDataFrame } from "@avandar/utils";

type ComputeBarValueExtentOptions = {
  data: Readonly<UnknownDataFrame>;
  series: readonly XYSeries[];
  axisStyle: Readonly<AxisStyle> | undefined;
  layout: "group" | "stack" | "percent";
  allBars: boolean;
};

function _computeBarValueExtent({
  data,
  series,
  axisStyle,
  layout,
  allBars,
}: Readonly<ComputeBarValueExtentOptions>): ValueExtent | undefined {
  if (!doesAxisNeedValueExtent(axisStyle)) {
    return undefined;
  }
  if (allBars && layout === "percent") {
    return { min: 0, max: 1 };
  }
  return getValueExtentFromSeries({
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

type UseBarChartStylePropsOptions = {
  data: Readonly<UnknownDataFrame>;
  series: readonly XYSeries[];
  chartStyle: Readonly<ChartStyle> | undefined;
  xAxisKey: string;
  tickFormatter: ((value: unknown) => string) | undefined;
  baseXAxisProps: ApplyChartStyleOptions["baseXAxisProps"];
  layout: "group" | "stack" | "percent";
  allBars: boolean;
};

/** Returns the resolved axis style props for a bar chart. */
export function useBarChartStyleProps({
  data,
  series,
  chartStyle,
  xAxisKey,
  tickFormatter,
  baseXAxisProps,
  layout,
  allBars,
}: Readonly<UseBarChartStylePropsOptions>): ChartStyleProps {
  const yExtent = useMemo(() => {
    return _computeBarValueExtent({
      data,
      series,
      axisStyle: chartStyle?.yAxis,
      layout,
      allBars,
    });
  }, [data, series, layout, allBars, chartStyle?.yAxis]);
  const xTickLabels = useXTickLabels({
    data,
    xAxisKey,
    tickAngle: chartStyle?.xAxis?.tickAngle,
    tickFormatter,
  });

  return useMemo(() => {
    return applyChartStyle({
      style: chartStyle,
      baseXAxisProps,
      yExtent,
      xTickLabels,
      axisRoles: getAxisRolesFromVizType("bar"),
    });
  }, [chartStyle, baseXAxisProps, yExtent, xTickLabels]);
}
