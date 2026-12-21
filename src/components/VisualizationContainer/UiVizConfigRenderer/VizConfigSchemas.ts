import { array, looseObject, object, string } from "zod";

const RequiredKeySchema = string();

// `looseObject` so per-series `label` and `color` survive the parse.
const SeriesArraySchema = array(looseObject({ key: string() })).min(1);

const NameValueConfigSchema = object({
  nameKey: RequiredKeySchema,
  valueKey: RequiredKeySchema,
});

/**
 * The Zod schemas `UiVizConfigRenderer` checks each chart type's
 * `UiVizConfig` against before drawing it. Each one requires the columns its
 * chart type cannot be drawn without.
 */
export const VizConfigSchemas = {
  /** Bar, line, and area charts: an X axis and at least one series. */
  XYSeriesConfigSchema: object({
    xAxisKey: RequiredKeySchema,
    series: SeriesArraySchema,
  }),

  /** Scatter plots: at least one series with a Y and an X column. */
  ScatterPlotConfigSchema: object({
    series: array(
      looseObject({ key: string().min(1), xKey: string().min(1) }),
    ).min(1),
  }),

  /** Pie charts: a name column and a value column. */
  PieChartConfigSchema: NameValueConfigSchema,

  /** Funnel charts: a name column and a value column. */
  FunnelChartConfigSchema: NameValueConfigSchema,

  /** Radar charts: a name column and at least one series. */
  RadarChartConfigSchema: object({
    nameKey: RequiredKeySchema,
    series: SeriesArraySchema,
  }),

  /** Bubble charts: at least one series with Y, X, and size columns. */
  BubbleChartConfigSchema: object({
    series: array(
      looseObject({
        key: string().min(1),
        xKey: string().min(1),
        sizeKey: string().min(1),
      }),
    ).min(1),
  }),
};
