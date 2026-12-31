import { prop } from "@avandar/utils";
import { useMemo } from "react";
import { getAxisRolesFromVizType } from "$/models/vizs/getAxisRolesFromVizType/getAxisRolesFromVizType";
import { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import { makeValueAxisDataFromNumbers } from "@/lib/ui/viz/axis/makeValueAxisDataFromNumbers/makeValueAxisDataFromNumbers";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";

/** Returns the resolved axis style props for a scatter chart. */
export function useScatterChartStyleProps({
  points,
  chartStyle,
}: Readonly<{
  points: ReadonlyArray<Readonly<{ x: number; y: number }>>;
  chartStyle: Readonly<ChartStyle> | undefined;
}>): ChartStyleProps {
  const xAxisData = useMemo(() => {
    return makeValueAxisDataFromNumbers(points.map(prop("x")));
  }, [points]);
  const yAxisData = useMemo(() => {
    return makeValueAxisDataFromNumbers(points.map(prop("y")));
  }, [points]);

  return useMemo(() => {
    return applyChartStyle({
      style: chartStyle,
      xAxisData,
      yAxisData,
      axisRoles: getAxisRolesFromVizType("scatter"),
    });
  }, [chartStyle, xAxisData, yAxisData]);
}
