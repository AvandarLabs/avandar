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

type CompositeLookup<T extends XYSeries["renderAs"]> = {
  item: CompositeChartSeries;
  renderAs: T;
  series: readonly XYSeries[];
  seriesByItem: ReadonlyMap<CompositeChartSeries, XYSeries>;
};

function _findCompositeSourceSeries<T extends XYSeries["renderAs"]>({
  item,
  renderAs,
  series,
  seriesByItem,
}: Readonly<CompositeLookup<T>>):
  | Extract<XYSeries, { renderAs: T }>
  | undefined {
  const byIdentity = seriesByItem.get(item);
  if (byIdentity !== undefined && byIdentity.renderAs === renderAs) {
    return byIdentity as Extract<XYSeries, { renderAs: T }>;
  }
  const byKeyAndType = series.find((candidate) => {
    return candidate.key === item.name && candidate.renderAs === renderAs;
  });
  return byKeyAndType as Extract<XYSeries, { renderAs: T }> | undefined;
}

function _getCompositeBarProps({
  item,
  series,
  seriesByItem,
}: Readonly<{
  item: CompositeChartSeries;
  series: readonly XYSeries[];
  seriesByItem: ReadonlyMap<CompositeChartSeries, XYSeries>;
}>): Partial<Omit<BarProps, "ref">> {
  const found = _findCompositeSourceSeries({
    item,
    renderAs: "bar",
    series,
    seriesByItem,
  });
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

function _getCompositeLineProps({
  item,
  series,
  seriesByItem,
}: Readonly<{
  item: CompositeChartSeries;
  series: readonly XYSeries[];
  seriesByItem: ReadonlyMap<CompositeChartSeries, XYSeries>;
}>): Partial<Omit<LineProps, "ref">> {
  const found = _findCompositeSourceSeries({
    item,
    renderAs: "line",
    series,
    seriesByItem,
  });
  if (found === undefined) {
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
  item,
  series,
  seriesByItem,
}: Readonly<{
  item: CompositeChartSeries;
  series: readonly XYSeries[];
  seriesByItem: ReadonlyMap<CompositeChartSeries, XYSeries>;
}>): Partial<Omit<ComponentProps<typeof Area>, "ref">> {
  const found = _findCompositeSourceSeries({
    item,
    renderAs: "area",
    series,
    seriesByItem,
  });
  if (found === undefined) {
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

function _buildCompositeSeries(series: readonly XYSeries[]): {
  compositeSeries: CompositeChartSeries[];
  seriesByItem: Map<CompositeChartSeries, XYSeries>;
} {
  const pairedSeries = series.map(
    (source): [CompositeChartSeries, XYSeries] => {
      return [
        {
          name: source.key,
          label: source.label,
          color: source.color,
          type: source.renderAs,
        },
        source,
      ];
    },
  );
  const compositeSeries = pairedSeries.map(([item]) => {
    return item;
  });
  const seriesByItem = new Map<CompositeChartSeries, XYSeries>(pairedSeries);
  return { compositeSeries, seriesByItem };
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
  const { compositeSeries, seriesByItem } = _buildCompositeSeries(series);
  const { chartMargin, xAxisProps, yAxisProps, restStyleProps } =
    buildMantineAxisLabelProps(styleProps, chartStyle);

  return (
    <MantineCompositeChart
      h={props.height}
      data={props.data}
      dataKey={props.xAxisKey}
      series={compositeSeries}
      curveType={DEFAULT_CURVE_TYPE}
      withLegend={props.withLegend}
      tooltipProps={props.tooltipProps}
      valueFormatter={props.valueFormatter}
      barProps={(item) => {
        return _getCompositeBarProps({ item, series, seriesByItem });
      }}
      lineProps={(item) => {
        return _getCompositeLineProps({ item, series, seriesByItem });
      }}
      areaProps={(item) => {
        return _getCompositeAreaProps({ item, series, seriesByItem });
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
