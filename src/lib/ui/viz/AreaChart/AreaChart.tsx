/**
 * NOTE: This component uses Recharts directly instead of Mantine's
 * `AreaChart` wrapper. Mantine's wrapper wraps each series' gradient
 * `<defs>` and fill `Area` together in a React Fragment before
 * handing the children to Recharts. Recharts resolves graphical
 * elements by reference inside `filterFormatItem`
 * (generateCategoricalChart.js), and the Fragment wrapping causes the
 * fill+stroke `Area` to be un-matched at render time: leaving only
 * the dots-only `Area` visible (dots, no line, no fill). The
 * `areaProps` escape hatch does not help because `withDots={false}`
 * removes the only Area that was successfully matching, resulting in
 * a completely blank chart.
 *
 * Using Recharts directly avoids the Fragment wrapping issue
 * entirely. The mixed-renderAs path still uses Mantine's
 * `CompositeChart` since composite mode triggers different rendering
 * logic internally.
 */
import { propEq } from "@avandar/utils";
import { Box } from "@mantine/core";
import { useId } from "react";
import {
  CartesianGrid,
  Legend,
  AreaChart as RechartsAreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  buildAreaAxisConfig,
  buildAreaSeriesSpecs,
  createAreaGradientElement,
  createAreaSeriesElement,
} from "@/lib/ui/viz/axis/buildAreaChartSpec";
import { getAreaStackingFromLayout } from "@/lib/ui/viz/axis/getAreaStackingFromLayout/getAreaStackingFromLayout";
import { useAreaChartStyleProps } from "@/lib/ui/viz/axis/useAreaChartStyleProps";
import { useDateAxisFormatters } from "@/lib/ui/viz/axis/useDateAxisFormatters";
import { X_AXIS_PADDING } from "@/lib/ui/viz/ChartConstants";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import { renderXYComposite } from "@/lib/ui/viz/renderXYComposite";
import type { AreaSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ChartStyleProps } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { AreaSeriesRenderSpec } from "@/lib/ui/viz/axis/buildAreaChartSpec";
import type { AreaLayout } from "@/lib/ui/viz/axis/getAreaStackingFromLayout/getAreaStackingFromLayout";
import type { XYChartProps } from "@/lib/ui/viz/ChartTypes";

type Props = XYChartProps & {
  /**
   * Area layout. "default" overlaps each series; "stacked" stacks
   * them; "percent" 100% stacks; "split" stacks positive and negative
   * values separately.
   */
  layout?: AreaLayout;
};

type AreaChartSetup = {
  allAreas: boolean;
  labelFormatter: ((label: unknown) => string) | undefined;
  styleProps: ChartStyleProps;
  axisConfig: ReturnType<typeof buildAreaAxisConfig>;
  seriesSpecs: AreaSeriesRenderSpec[];
  stackOffset: "none" | "expand" | "sign";
};

const STACK_OFFSET_FOR_LAYOUT: Record<
  NonNullable<Props["layout"]>,
  "none" | "expand" | "sign"
> = {
  default: "none",
  stacked: "none",
  percent: "expand",
  split: "sign",
};

const BASE_X_AXIS_PROPS = { padding: X_AXIS_PADDING } as const;

function _formatTooltipValue(value: unknown): string {
  return formatChartNumber(value);
}

function useAreaChartSetup(props: Props): AreaChartSetup {
  const layout = props.layout ?? "default";
  const gradientPrefix = useId();
  const { tickFormatter, labelFormatter } = useDateAxisFormatters({
    dateColumns: props.dateColumns,
    xAxisKey: props.xAxisKey,
    dateFormat: props.dateFormat ?? "YYYY-MM-DD",
    timezone: props.timezone,
  });
  const allAreas = props.series.every(propEq("renderAs", "area"));
  const styleProps = useAreaChartStyleProps({
    data: props.data,
    series: props.series,
    chartStyle: props.chartStyle,
    xAxisKey: props.xAxisKey,
    tickFormatter,
    baseXAxisProps: BASE_X_AXIS_PROPS,
    layout,
    allAreas,
  });
  // Same value the extent calculation bucketed by, so the drawn stacks
  // and the resolved domain can never disagree.
  const { sharedStackId } = getAreaStackingFromLayout(layout);
  const seriesSpecs = allAreas
    ? buildAreaSeriesSpecs(
        props.series as readonly AreaSeries[],
        gradientPrefix,
        sharedStackId,
      )
    : [];
  const axisConfig = buildAreaAxisConfig({
    xAxisKey: props.xAxisKey,
    tickFormatter,
    styleProps,
    chartStyle: props.chartStyle,
  });
  return {
    allAreas,
    labelFormatter,
    styleProps,
    axisConfig,
    seriesSpecs,
    stackOffset: STACK_OFFSET_FOR_LAYOUT[layout],
  };
}

/** Renders area chart. */
export function AreaChart(props: Props): JSX.Element {
  const { height = 500, withLegend = false } = props;
  const setup = useAreaChartSetup(props);

  if (!setup.allAreas) {
    return renderXYComposite({
      ...props,
      height,
      withLegend,
      tooltipProps: { labelFormatter: setup.labelFormatter },
      styleProps: setup.styleProps,
      valueFormatter: formatChartNumber,
    });
  }

  const { styleProps, axisConfig, seriesSpecs, stackOffset } = setup;
  const chartData = props.data as Array<Record<string, unknown>>;
  const hasGrid = styleProps.gridProps !== undefined;
  const showX = styleProps.withXAxis !== false;
  const showY = styleProps.withYAxis !== false;

  return (
    <Box h={height} w="100%">
      <ResponsiveContainer width="100%" height="100%">
        <RechartsAreaChart
          data={chartData}
          margin={axisConfig.margin}
          stackOffset={stackOffset}
        >
          <defs>
            {seriesSpecs.map((spec) => {
              return createAreaGradientElement(spec.gradient);
            })}
          </defs>
          {hasGrid ? <CartesianGrid {...styleProps.gridProps} /> : null}
          {showX ? <XAxis {...axisConfig.xAxisProps} /> : null}
          {showY ? <YAxis {...axisConfig.yAxisProps} /> : null}
          {withLegend ? <Legend {...styleProps.legendProps} /> : null}
          <Tooltip
            labelFormatter={setup.labelFormatter}
            formatter={_formatTooltipValue}
          />
          {seriesSpecs.map(createAreaSeriesElement)}
        </RechartsAreaChart>
      </ResponsiveContainer>
    </Box>
  );
}
