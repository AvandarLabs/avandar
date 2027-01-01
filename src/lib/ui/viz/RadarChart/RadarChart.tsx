import { RadarChart as MantineRadarChart } from "@mantine/charts";
import { useMemo } from "react";
import { MeasuredPlotRoot } from "@/lib/ui/viz/MeasuredPlotRoot";
import { makeLegendPropsFromPosition } from "@/lib/ui/viz/legend/makeLegendPropsFromPosition/makeLegendPropsFromPosition";
import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { RadarSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { UnknownDataFrame } from "@avandar/utils";

type Props = {
  data: UnknownDataFrame;
  nameKey: string;
  series: readonly RadarSeries[];
  height?: number | string;
  withLegend?: boolean;
  chartStyle?: ChartStyle;
  retainPlotSize?: boolean;
};

const DEFAULT_FILL_OPACITY = 0.2;

/** Renders radar chart. */
export function RadarChart({
  data,
  nameKey,
  series,
  height = 300,
  withLegend = true,
  chartStyle,
  retainPlotSize,
}: Props): JSX.Element {
  const mantineSeries = useMemo(() => {
    return series.map((s) => {
      return {
        name: s.key,
        label: s.label,
        color: s.color ?? "blue.6",
        opacity: s.fillOpacity ?? DEFAULT_FILL_OPACITY,
        strokeWidth: s.strokeWidth,
      };
    });
  }, [series]);

  const legendProps = makeLegendPropsFromPosition(chartStyle?.legend?.position);

  return (
    <MantineRadarChart
      component={retainPlotSize ? MeasuredPlotRoot : undefined}
      h={height}
      w="100%"
      data={data as Array<Record<string, unknown>>}
      dataKey={nameKey}
      series={mantineSeries}
      withTooltip
      withLegend={withLegend}
      legendProps={legendProps}
    />
  );
}
