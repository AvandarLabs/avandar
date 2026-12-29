import { useMemo } from "react";
import { makeCategoryAxisDataKeyFromKey } from "@/lib/ui/viz/axis/categoryAxis/makeCategoryAxisDataKeyFromKey/makeCategoryAxisDataKeyFromKey";
import { useCategoryAxisLayout } from "@/lib/ui/viz/axis/categoryAxis/useCategoryAxisLayout";
import { useDateAxisFormatters } from "@/lib/ui/viz/axis/useDateAxisFormatters";
import type { XYChartProps } from "@/lib/ui/viz/ChartTypes";

type XAxisLabels = ReturnType<typeof useDateAxisFormatters> &
  ReturnType<typeof useCategoryAxisLayout>;

/**
 * Labels the X axis of a bar, line, area, or mixed chart. Dates show in the
 * language of the app, and every label is laid out to fit the chart. Render
 * `geometryObserver` inside the chart, or the layout never arrives.
 */
export function useXAxisLabels({
  data,
  dateColumns,
  xAxisKey,
  series,
  chartStyle,
}: Readonly<XYChartProps>): XAxisLabels {
  const dateFormatters = useDateAxisFormatters({
    data,
    dateColumns,
    xAxisKey,
  });
  const baseXAxisProps = useMemo(() => {
    return {
      ...dateFormatters.baseXAxisProps,
      dataKey: makeCategoryAxisDataKeyFromKey(xAxisKey),
    };
  }, [dateFormatters.baseXAxisProps, xAxisKey]);
  const layout = useCategoryAxisLayout({
    data,
    xAxisKey,
    series,
    xAxisStyle: chartStyle?.xAxis,
    dateFormatter: dateFormatters.tickFormatter,
  });
  return { ...dateFormatters, baseXAxisProps, ...layout };
}
