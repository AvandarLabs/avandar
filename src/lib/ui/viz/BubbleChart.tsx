/**
 * NOTE: This component uses Recharts directly instead of Mantine's
 * `BubbleChart` wrapper. Mantine's BubbleChart is single-series only
 * (one `dataKey` triple). We use Recharts directly to support per-series
 * `xKey`/`key`/`sizeKey` triples for Excel parity, where a bubble chart
 * can compare multiple independent clouds of bubbles on the same canvas.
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
  ZAxis,
} from "recharts";
import { buildRechartsAxisLabels } from "@/lib/ui/viz/axis/buildRechartsAxisLabels";
import { useBubbleChartStyleProps } from "@/lib/ui/viz/axis/useBubbleChartStyleProps";
import {
  BUBBLE_SIZE_RANGE,
  CHART_COLOR_SWATCHES,
} from "@/lib/ui/viz/ChartConstants";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { BubbleSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { UnknownDataFrame } from "@avandar/utils";
import type { XAxisProps, YAxisProps } from "recharts";

type Props = {
  data: UnknownDataFrame;
  /** One entry per independent (X, Y, size) cloud of bubbles. */
  series: readonly BubbleSeries[];
  height?: number | string;
  chartStyle?: ChartStyle;
};

type BubbleSeriesPoints = {
  series: BubbleSeries;
  points: Array<{ x: number; y: number; z: number }>;
};

const TOOLTIP_CURSOR = { strokeDasharray: "3 3" } as const;

function _formatCompactTick(value: unknown): string {
  return formatChartNumber(value, { compact: true });
}

function _formatTooltipValue(value: unknown): string {
  return formatChartNumber(value);
}

function _buildBubbleSeriesData({
  data,
  series,
}: {
  data: UnknownDataFrame;
  series: readonly BubbleSeries[];
}): BubbleSeriesPoints[] {
  return series.map((s) => {
    const points = data
      .map((row) => {
        const rowObject = row as Record<string, unknown>;
        return {
          x: Number(rowObject[s.xKey]),
          y: Number(rowObject[s.key]),
          z: Number(rowObject[s.sizeKey]),
        };
      })
      .filter((point) => {
        return (
          Number.isFinite(point.x) &&
          Number.isFinite(point.y) &&
          Number.isFinite(point.z)
        );
      });
    return { series: s, points };
  });
}

function _buildBubbleAxisConfig({
  styleProps,
  chartStyle,
}: {
  styleProps: ChartStyleProps;
  chartStyle: Readonly<ChartStyle> | undefined;
}): {
  margin: { top: number; right: number; bottom: number; left: number };
  xAxisProps: Omit<XAxisProps, "ref">;
  yAxisProps: Omit<YAxisProps, "ref">;
} {
  const labels = buildRechartsAxisLabels({ chartStyle });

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
      width: 64,
      tickFormatter: _formatCompactTick,
      ...styleProps.yAxisProps,
      label: labels.yLabel,
    },
  };
}

function _resolveBubbleSeriesColor({
  series,
  idx,
}: {
  series: BubbleSeries;
  idx: number;
}): string {
  return (
    series.color ?? CHART_COLOR_SWATCHES[idx % CHART_COLOR_SWATCHES.length]!
  );
}

/**
 * Multi-series bubble chart (Excel parity). Each series carries its own
 * `xKey`, `key` (Y), and `sizeKey` so completely unrelated metric triples
 * can be compared on the same canvas.
 */
export function BubbleChart(props: Props): JSX.Element {
  const { data, series, height = 500, chartStyle } = props;
  const seriesData = useMemo(() => {
    return _buildBubbleSeriesData({ data, series });
  }, [data, series]);
  const styleProps = useBubbleChartStyleProps({
    data,
    series,
    seriesData,
    chartStyle,
  });
  const { margin, xAxisProps, yAxisProps } = _buildBubbleAxisConfig({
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
          <ZAxis dataKey="z" type="number" range={BUBBLE_SIZE_RANGE} />
          <Tooltip cursor={TOOLTIP_CURSOR} formatter={_formatTooltipValue} />
          {series.length > 1 ? <Legend {...styleProps.legendProps} /> : null}
          {seriesData.map(({ series: s, points }, idx) => {
            return (
              <Scatter
                key={`${s.key}-${idx}`}
                name={s.label ?? `${s.key} vs ${s.xKey}`}
                data={points}
                fill={_resolveBubbleSeriesColor({ series: s, idx })}
              />
            );
          })}
        </RechartsScatterChart>
      </ResponsiveContainer>
    </Box>
  );
}
