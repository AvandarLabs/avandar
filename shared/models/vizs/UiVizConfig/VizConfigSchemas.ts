import { array, looseObject, object, string } from "zod";

// Reject blank keys without trimming meaningful spaces from column names.
const RequiredKeySchema = string().regex(/\S/);

// `looseObject` so per-series `label` and `color` survive the parse.
const SeriesArraySchema = array(looseObject({ key: RequiredKeySchema })).min(1);

const NameValueConfigSchema = object({
  nameKey: RequiredKeySchema,
  valueKey: RequiredKeySchema,
});

/**
 * Required slots for each built-in chart. Use the same checks when deciding
 * whether a chart fits a chat result and when rendering the chart.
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
      looseObject({ key: RequiredKeySchema, xKey: RequiredKeySchema }),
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
        key: RequiredKeySchema,
        xKey: RequiredKeySchema,
        sizeKey: RequiredKeySchema,
      }),
    ).min(1),
  }),
};
