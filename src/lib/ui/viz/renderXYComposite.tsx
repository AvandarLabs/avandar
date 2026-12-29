import { propEq } from "@avandar/utils";
import { CompositeChart as MantineCompositeChart } from "@mantine/charts";
import { DEFAULT_CURVE_TYPE } from "$/models/vizs/CurveType";
import { buildMantineAxisLabelProps } from "@/lib/ui/viz/axis/buildMantineAxisLabelProps";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { XYSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { UnknownDataFrame } from "@avandar/utils";
import type { CompositeChartSeries } from "@mantine/charts";
import type { ComponentProps, ReactNode } from "react";
import type { Area, BarProps, LineProps } from "recharts";

type Props = {
  data: UnknownDataFrame;
  xAxisKey: string;
  series: readonly XYSeries[];
  height: number | string;
  withLegend: boolean;
  tooltipProps?: ComponentProps<typeof MantineCompositeChart>["tooltipProps"];
  styleProps: ReturnType<typeof applyChartStyle>;
  valueFormatter?: (value: number) => string;
  chartStyle?: ChartStyle;

  /** `"none"` draws neighboring bar categories touching. */
  barGap?: "default" | "none";

  /** Rendered inside the chart, where it can read the chart's own size. */
  children?: ReactNode;
};

function _getCompositeBarProps({
  series,
  seriesName,
}: {
  series: readonly XYSeries[];
  seriesName: string;
}): Partial<Omit<BarProps, "ref">> {
  const found = series.find(propEq("key", seriesName));
  if (found === undefined || found.renderAs !== "bar") {
    return {};
  }
  return {
    ...(found.fillOpacity !== undefined
      ? { fillOpacity: found.fillOpacity }
      : {}),
    ...(found.stackId !== undefined ? { stackId: found.stackId } : {}),
  };
}

function _getCompositeLineProps({
  series,
  seriesName,
}: {
  series: readonly XYSeries[];
  seriesName: string;
}): Partial<Omit<LineProps, "ref">> {
  const found = series.find(propEq("key", seriesName));
  if (found === undefined || found.renderAs !== "line") {
    return {};
  }
  return {
    ...(found.strokeWidth !== undefined
      ? { strokeWidth: found.strokeWidth }
      : {}),
    type: found.curveType ?? DEFAULT_CURVE_TYPE,
    ...(found.withDots !== undefined ? { dot: found.withDots } : {}),
  };
}

function _getCompositeAreaProps({
  series,
  seriesName,
}: {
  series: readonly XYSeries[];
  seriesName: string;
}): Partial<Omit<ComponentProps<typeof Area>, "ref">> {
  const found = series.find(propEq("key", seriesName));
  if (found === undefined || found.renderAs !== "area") {
    return {};
  }
  return {
    ...(found.strokeWidth !== undefined
      ? { strokeWidth: found.strokeWidth }
      : {}),
    ...(found.fillOpacity !== undefined
      ? { fillOpacity: found.fillOpacity }
      : {}),
    type: found.curveType ?? DEFAULT_CURVE_TYPE,
    ...(found.withDots !== undefined ? { dot: found.withDots } : {}),
  };
}

/**
 * Renders an XY chart whose series mix `renderAs` types (bar / line /
 * area), via Mantine's CompositeChart. Series-specific settings
 * (strokeWidth, fillOpacity, curveType, withDots, stackId) are
 * applied per-series via the `barProps` / `lineProps` / `areaProps`
 * callbacks.
 */
export function renderXYComposite(props: Props): JSX.Element {
  const { series, styleProps, chartStyle, barGap } = props;
  const compositeSeries: CompositeChartSeries[] = series.map((s) => {
    return { name: s.key, label: s.label, color: s.color, type: s.renderAs };
  });
  const { chartMargin, xAxisProps, yAxisProps, restStyleProps } =
    buildMantineAxisLabelProps(styleProps, chartStyle);

  return (
    <MantineCompositeChart
      h={props.height}
      data={props.data}
      dataKey={props.xAxisKey}
      series={compositeSeries}
      withLegend={props.withLegend}
      tooltipProps={props.tooltipProps}
      valueFormatter={props.valueFormatter}
      barProps={(s) => {
        return _getCompositeBarProps({ series, seriesName: s.name });
      }}
      lineProps={(s) => {
        return _getCompositeLineProps({ series, seriesName: s.name });
      }}
      areaProps={(s) => {
        return _getCompositeAreaProps({ series, seriesName: s.name });
      }}
      composedChartProps={{
        margin: chartMargin,
        ...(barGap === "none" ? { barCategoryGap: 0 } : {}),
      }}
      xAxisProps={xAxisProps}
      yAxisProps={yAxisProps}
      {...restStyleProps}
    >
      {props.children}
    </MantineCompositeChart>
  );
}
