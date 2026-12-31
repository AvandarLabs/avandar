import { propEq } from "@avandar/utils";
import { BarChart as MantineBarChart } from "@mantine/charts";
import { buildMantineAxisLabelProps } from "@/lib/ui/viz/axis/buildMantineAxisLabelProps";
import { useBarChartStyleProps } from "@/lib/ui/viz/axis/useBarChartStyleProps";
import { useXAxisLabels } from "@/lib/ui/viz/axis/useXAxisLabels";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import { renderXYComposite } from "@/lib/ui/viz/renderXYComposite";
import type { BarSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { XYChartProps } from "@/lib/ui/viz/ChartTypes";
import type { ReactNode } from "react";
import type { BarProps } from "recharts";

type Props = XYChartProps & {
  /**
   * Bar layout when every series renders as bars. Composite renders
   * (mixed `renderAs`) ignore this prop and always group.
   */
  layout?: "group" | "stack" | "percent";

  /**
   * Space between bar categories. `"none"` draws neighboring bars touching.
   * Unset or `"default"` keeps Recharts' default gap.
   */
  barGap?: "default" | "none";
};

const BAR_LAYOUT_TO_MANTINE: Record<
  NonNullable<Props["layout"]>,
  "default" | "stacked" | "percent"
> = {
  group: "default",
  stack: "stacked",
  percent: "percent",
};

function _getBarProps({
  barSeries,
  seriesName,
}: {
  barSeries: readonly BarSeries[];
  seriesName: string;
}): Partial<Omit<BarProps, "ref">> {
  const found = barSeries.find(propEq("key", seriesName));
  if (found === undefined) {
    return {};
  }
  return {
    ...(found.fillOpacity !== undefined
      ? { fillOpacity: found.fillOpacity }
      : {}),
    ...(found.stackId !== undefined ? { stackId: found.stackId } : {}),
  };
}

function useBarChartSetup(props: Props): {
  allBars: boolean;
  tooltipProps: { labelFormatter: (label: unknown) => string } | undefined;
  styleProps: ChartStyleProps;
  geometryObserver: ReactNode;
} {
  const { baseXAxisProps, tooltipProps, xAxisLayoutProps, geometryObserver } =
    useXAxisLabels(props);
  const allBars = props.series.every(propEq("renderAs", "bar"));
  const styleProps = useBarChartStyleProps({
    data: props.data,
    series: props.series,
    chartStyle: props.chartStyle,
    baseXAxisProps,
    xAxisLayoutProps,
    layout: props.layout ?? "group",
    allBars,
  });
  return { allBars, tooltipProps, styleProps, geometryObserver };
}

/** Renders bar chart. */
export function BarChart(props: Props): JSX.Element {
  const { height = 500, withLegend = false, layout = "group", barGap } = props;
  const { allBars, tooltipProps, styleProps, geometryObserver } =
    useBarChartSetup(props);

  if (!allBars) {
    return renderXYComposite({
      ...props,
      height,
      withLegend,
      tooltipProps,
      styleProps,
      valueFormatter: formatChartNumber,
      children: geometryObserver,
    });
  }

  const barSeries = props.series as readonly BarSeries[];
  const { chartMargin, xAxisProps, yAxisProps, restStyleProps } =
    buildMantineAxisLabelProps(styleProps, props.chartStyle);

  return (
    <MantineBarChart
      h={height}
      data={props.data}
      dataKey={props.xAxisKey}
      type={BAR_LAYOUT_TO_MANTINE[layout]}
      withLegend={withLegend}
      tooltipProps={tooltipProps}
      valueFormatter={formatChartNumber}
      series={barSeries.map((s) => {
        return { name: s.key, label: s.label, color: s.color };
      })}
      barProps={(s) => {
        return _getBarProps({ barSeries, seriesName: s.name });
      }}
      barChartProps={{
        margin: chartMargin,
        ...(barGap === "none" ? { barCategoryGap: 0 } : {}),
      }}
      xAxisProps={xAxisProps}
      yAxisProps={yAxisProps}
      {...restStyleProps}
    >
      {geometryObserver}
    </MantineBarChart>
  );
}
