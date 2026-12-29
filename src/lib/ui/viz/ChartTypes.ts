import type { ChartStyle } from "$/models/vizs/ChartStyle.types";
import type { XYSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { UnknownDataFrame } from "@avandar/utils";

/**
 * Common props for XY charts (bar / line / area). Each chart wrapper
 * accepts a `series` array; when any series's `renderAs` differs from
 * the wrapper's own type, the wrapper falls back to a composite
 * renderer.
 */
export type XYChartProps = {
  data: UnknownDataFrame;
  xAxisKey: string;
  series: readonly XYSeries[];
  height: number | string;
  withLegend?: boolean;
  chartStyle?: ChartStyle;

  /**
   * Names of the columns that hold dates. When `xAxisKey` is one of them,
   * ticks and tooltip headers show dates in the app's language, at the
   * detail the data has.
   */
  dateColumns?: ReadonlySet<string>;
};
