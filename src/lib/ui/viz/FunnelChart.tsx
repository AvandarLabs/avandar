import { FunnelChart as MantineFunnelChart } from "@mantine/charts";
import { useMemo } from "react";
import { CHART_COLORS } from "@/lib/ui/viz/ChartConstants";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import { MeasuredPlotRoot } from "@/lib/ui/viz/MeasuredPlotRoot";
import type { UnknownDataFrame } from "@avandar/utils";

type Props = {
  data: UnknownDataFrame;
  nameKey: string;
  valueKey: string;
  seriesColors?: Record<string, string>;
  size?: number;
  retainPlotSize?: boolean;
};

/** Renders funnel chart. */
export function FunnelChart({
  data,
  nameKey,
  valueKey,
  seriesColors,
  size = 300,
  retainPlotSize,
}: Props): JSX.Element {
  const chartData = useMemo(() => {
    return data.map((row, index) => {
      const r = row as Record<string, unknown>;
      const name = String(r[nameKey] ?? "");
      return {
        name,
        value: Number(r[valueKey] ?? 0),
        color:
          seriesColors?.[name] ??
          CHART_COLORS[index % CHART_COLORS.length] ??
          "blue.6",
      };
    });
  }, [data, nameKey, valueKey, seriesColors]);

  return (
    <MantineFunnelChart
      component={retainPlotSize ? MeasuredPlotRoot : undefined}
      data={chartData}
      size={size}
      withLabels
      valueFormatter={formatChartNumber}
    />
  );
}
