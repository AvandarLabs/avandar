import { DonutChart, PieChart as MantinePieChart } from "@mantine/charts";
import { useMemo } from "react";
import { CHART_COLORS } from "@/lib/ui/viz/ChartConstants";
import { MeasuredPlotRoot } from "@/lib/ui/viz/MeasuredPlotRoot";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import type { UnknownDataFrame } from "@avandar/utils";

type Props = {
  data: UnknownDataFrame;
  nameKey: string;
  valueKey: string;
  isDonut: boolean;
  withLabels: boolean;
  labelsType: "value" | "percent";
  seriesColors?: Record<string, string>;
  size?: number;
  retainPlotSize?: boolean;
};

/** Renders pie chart. */
export function PieChart({
  data,
  nameKey,
  valueKey,
  isDonut,
  withLabels,
  labelsType,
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

  if (isDonut) {
    return (
      <DonutChart
        component={retainPlotSize ? MeasuredPlotRoot : undefined}
        data={chartData}
        size={size}
        withLabels={withLabels}
        labelsType={labelsType}
        valueFormatter={formatChartNumber}
      />
    );
  }

  return (
    <MantinePieChart
      component={retainPlotSize ? MeasuredPlotRoot : undefined}
      data={chartData}
      size={size}
      withLabels={withLabels}
      labelsType={labelsType}
      valueFormatter={formatChartNumber}
    />
  );
}
