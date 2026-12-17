/**
 * NOTE: This component uses Recharts directly instead of Mantine's
 * `ScatterChart` wrapper. Mantine's legend maps `data[index].name` with no
 * bounds check, so removing a series while the legend is shown crashes when
 * the legend payload and the shrunk `data` array fall out of sync. Building
 * the Recharts elements directly (mirroring `BubbleChart`) avoids that,
 * renders per-series color/label explicitly, and lets each axis label carry
 * its own color instead of Mantine's single shared `axisLabel` style.
 */
import { Box } from "@mantine/core";
import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  ScatterChart as RechartsScatterChart,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { buildRechartsAxisLabels } from "@/lib/ui/viz/axis/buildRechartsAxisLabels";
import { useScatterChartStyleProps } from "@/lib/ui/viz/axis/useScatterChartStyleProps";
import { CHART_COLOR_SWATCHES } from "@/lib/ui/viz/ChartConstants";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { ScatterSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ScatterChartSeries } from "@mantine/charts";
import type { XAxisProps, YAxisProps } from "recharts";

type Props = {
  data: UnknownDataFrame;
  /** One entry per independent (X, Y) cloud of points. */
  series: readonly ScatterSeries[];
  height?: number | string;
  chartStyle?: ChartStyle;
};

const TOOLTIP_CURSOR = { strokeDasharray: "3 3" } as const;

function _formatCompactTick(value: unknown): string {
  return formatChartNumber(value, { compact: true });
}

function _formatTooltipValue(value: unknown): string {
  return formatChartNumber(value);
}

function _buildScatterSeries({
  data,
  series,
}: {
  data: UnknownDataFrame;
  series: readonly ScatterSeries[];
}): ScatterChartSeries[] {
  return series.map((s, idx) => {
    const color =
      s.color ?? CHART_COLOR_SWATCHES[idx % CHART_COLOR_SWATCHES.length]!;
    const points = data
      .map((row) => {
        const rowObject = row as Record<string, unknown>;
        return { x: Number(rowObject[s.xKey]), y: Number(rowObject[s.key]) };
      })
      .filter((point) => {
        return Number.isFinite(point.x) && Number.isFinite(point.y);
      });
    return { name: s.label ?? `${s.key} vs ${s.xKey}`, color, data: points };
  });
}

function _buildScatterAxisConfig({
  series,
  styleProps,
  chartStyle,
}: {
  series: readonly ScatterSeries[];
  styleProps: ChartStyleProps;
  chartStyle: Readonly<ChartStyle> | undefined;
}): {
  margin: { top: number; right: number; bottom: number; left: number };
  xAxisProps: Omit<XAxisProps, "ref">;
  yAxisProps: Omit<YAxisProps, "ref">;
} {
  const firstSeries = series.length === 1 ? series[0] : undefined;
  const labels = buildRechartsAxisLabels({
    chartStyle,
    xLabelOverride: chartStyle?.xAxis?.label ?? firstSeries?.xKey,
    yLabelOverride: chartStyle?.yAxis?.label ?? firstSeries?.key,
  });

  return {
    margin: labels.margin,
    xAxisProps: {
      dataKey: "x",
      type: "number",
      name: "x",
      tickFormatter: _formatCompactTick,
      ...styleProps.xAxisProps,
      label: labels.xLabel,
    },
    yAxisProps: {
      dataKey: "y",
      type: "number",
      name: "y",
      width: labels.hasYLabel ? 80 : 64,
      tickFormatter: _formatCompactTick,
      ...styleProps.yAxisProps,
      label: labels.yLabel,
    },
  };
}

/**
 * Multi-series scatter chart (Excel parity). Each series has its own
 * `xKey` / `key` (Y) pair so unrelated metric columns can share one canvas.
 */
export function ScatterChart(props: Props): JSX.Element {
  const { data, series, height = 500, chartStyle } = props;
  const scatterSeries = useMemo(() => {
    return _buildScatterSeries({ data, series });
  }, [data, series]);
  const styleProps = useScatterChartStyleProps({
    data,
    series,
    scatterSeries,
    chartStyle,
  });
  const { margin, xAxisProps, yAxisProps } = _buildScatterAxisConfig({
    series,
    styleProps,
    chartStyle,
  });

  return (
    <Box h={height} w="100%">
      <ResponsiveContainer width="100%" height="100%">
        <RechartsScatterChart margin={margin}>
          <CartesianGrid {...styleProps.gridProps} />
          {styleProps.withXAxis !== false ? <XAxis {...xAxisProps} /> : null}
          {styleProps.withYAxis !== false ? <YAxis {...yAxisProps} /> : null}
          <Tooltip cursor={TOOLTIP_CURSOR} formatter={_formatTooltipValue} />
          <Legend {...styleProps.legendProps} />
          {scatterSeries.map((s, idx) => {
            return (
              <Scatter
                key={`${s.name}-${idx}`}
                name={s.name}
                data={s.data}
                fill={s.color}
              />
            );
          })}
        </RechartsScatterChart>
      </ResponsiveContainer>
    </Box>
  );
}
