import { DonutChart, PieChart as MantinePieChart } from "@mantine/charts";
import { useMemo } from "react";
import { CHART_COLORS } from "@/lib/ui/viz/ChartConstants";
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
      data={chartData}
      size={size}
      withLabels={withLabels}
      labelsType={labelsType}
      valueFormatter={formatChartNumber}
    />
  );
}
