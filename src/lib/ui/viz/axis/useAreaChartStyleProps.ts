import { useMemo } from "react";
import { getAxisRolesFromVizType } from "$/models/vizs/getAxisRolesFromVizType/getAxisRolesFromVizType";
import { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import { applySharedStackId } from "@/lib/ui/viz/axis/applySharedStackId/applySharedStackId";
import { getAreaStackingFromLayout } from "@/lib/ui/viz/axis/getAreaStackingFromLayout/getAreaStackingFromLayout";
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
import type { AreaLayout } from "@/lib/ui/viz/axis/getAreaStackingFromLayout/getAreaStackingFromLayout";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import type { UnknownDataFrame } from "@avandar/utils";

function _makeAreaValueAxisData({
  data,
  series,
  layout,
  allAreas,
}: Readonly<{
  data: Readonly<UnknownDataFrame>;
  series: readonly XYSeries[];
  layout: AreaLayout;
  allAreas: boolean;
}>): ValueAxisData {
  const { isPercent, sharedStackId } = getAreaStackingFromLayout(layout);
  if (allAreas && isPercent) {
    return PERCENT_VALUE_AXIS_DATA;
  }
  return makeValueAxisDataFromSeries({
    data,
    series: applySharedStackId({
      series: series.map((seriesConfig) => {
        return { key: seriesConfig.key };
      }),
      sharedStackId: allAreas ? sharedStackId : undefined,
    }),
  });
}

type UseAreaChartStylePropsParams = {
  data: Readonly<UnknownDataFrame>;
  series: readonly XYSeries[];
  chartStyle: Readonly<ChartStyle> | undefined;
  baseXAxisProps: ApplyChartStyleOptions["baseXAxisProps"];
  xAxisLayoutProps: ApplyChartStyleOptions["xAxisLayoutProps"];
  layout: AreaLayout;
  allAreas: boolean;
};

/** Returns the resolved axis style props for an area chart. */
export function useAreaChartStyleProps({
  data,
  series,
  chartStyle,
  baseXAxisProps,
  xAxisLayoutProps,
  layout,
  allAreas,
}: Readonly<UseAreaChartStylePropsParams>): ChartStyleProps {
  const yAxisData = useMemo(() => {
    return _makeAreaValueAxisData({ data, series, layout, allAreas });
  }, [data, series, layout, allAreas]);

  return useMemo(() => {
    return applyChartStyle({
      style: chartStyle,
      baseXAxisProps,
      xAxisLayoutProps,
      yAxisData,
      axisRoles: getAxisRolesFromVizType("area"),
    });
  }, [chartStyle, baseXAxisProps, xAxisLayoutProps, yAxisData]);
}
