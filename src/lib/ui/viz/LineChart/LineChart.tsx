import { propEq } from "@avandar/utils";
import { LineChart as MantineLineChart } from "@mantine/charts";
import { DEFAULT_CURVE_TYPE } from "$/models/vizs/CurveType";
import { buildMantineAxisLabelProps } from "@/lib/ui/viz/axis/buildMantineAxisLabelProps";
import { useLineChartStyleProps } from "@/lib/ui/viz/axis/useLineChartStyleProps";
import { useXAxisLabels } from "@/lib/ui/viz/axis/useXAxisLabels";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import { renderXYComposite } from "@/lib/ui/viz/renderXYComposite";
import type { LineSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { XYChartProps } from "@/lib/ui/viz/ChartTypes";
import type { LineChartSeries } from "@mantine/charts";
import type { ReactNode } from "react";
import type { LineProps } from "recharts";

type Props = XYChartProps;

function _getLineProps({
  lineSeries,
  seriesName,
}: {
  lineSeries: readonly LineSeries[];
  seriesName: string;
}): Partial<Omit<LineProps, "ref">> {
  const found = lineSeries.find(propEq("key", seriesName));
  if (found === undefined) {
    return {};
  }
  return {
    ...(found.strokeWidth !== undefined
      ? { strokeWidth: found.strokeWidth }
      : {}),
    ...(found.withDots !== undefined ? { dot: found.withDots } : {}),
  };
}

function _toMantineLineSeries(
  lineSeries: readonly LineSeries[],
): LineChartSeries[] {
  return lineSeries.map((s): LineChartSeries => {
    return {
      name: s.key,
      label: s.label,
      color: s.color,
      curveType: s.curveType ?? DEFAULT_CURVE_TYPE,
    };
  });
}

function useLineChartSetup(props: Props): {
  allLines: boolean;
  tooltipProps: { labelFormatter: (label: unknown) => string } | undefined;
  styleProps: ChartStyleProps;
  geometryObserver: ReactNode;
} {
  const { baseXAxisProps, tooltipProps, xAxisLayoutProps, geometryObserver } =
    useXAxisLabels(props);
  const styleProps = useLineChartStyleProps({
    data: props.data,
    series: props.series,
    chartStyle: props.chartStyle,
    baseXAxisProps,
    xAxisLayoutProps,
  });
  return {
    allLines: props.series.every(propEq("renderAs", "line")),
    tooltipProps,
    styleProps,
    geometryObserver,
  };
}

/** Renders line chart. */
export function LineChart(props: Props): JSX.Element {
  const { height = 500, withLegend = false } = props;
  const { allLines, tooltipProps, styleProps, geometryObserver } =
    useLineChartSetup(props);

  if (!allLines) {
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

  const lineSeries = props.series as readonly LineSeries[];
  const { chartMargin, xAxisProps, yAxisProps, restStyleProps } =
    buildMantineAxisLabelProps(styleProps, props.chartStyle);

  return (
    <MantineLineChart
      h={height}
      data={props.data}
      dataKey={props.xAxisKey}
      withLegend={withLegend}
      tooltipProps={tooltipProps}
      valueFormatter={formatChartNumber}
      series={_toMantineLineSeries(lineSeries)}
      lineProps={(s) => {
        return _getLineProps({ lineSeries, seriesName: s.name });
      }}
      lineChartProps={{ margin: chartMargin }}
      xAxisProps={xAxisProps}
      yAxisProps={yAxisProps}
      {...restStyleProps}
    >
      {geometryObserver}
    </MantineLineChart>
  );
}
