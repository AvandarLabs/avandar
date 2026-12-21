import { match } from "ts-pattern";
import { array, looseObject, object, string } from "zod";
import type { BuiltInUiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";

const NonBlankColumnNameSchema = string().refine((value) => {
  return value.trim().length > 0;
});

const KeySeriesArraySchema = array(
  looseObject({ key: NonBlankColumnNameSchema }),
).min(1);

const XYSeriesSchema = object({
  xAxisKey: NonBlankColumnNameSchema,
  series: KeySeriesArraySchema,
});

const ScatterPlotSchema = object({
  // `looseObject` so per-series `label` / `color` survive the parse.
  series: array(
    looseObject({
      key: NonBlankColumnNameSchema,
      xKey: NonBlankColumnNameSchema,
    }),
  ).min(1),
});

const NameValueSchema = object({
  nameKey: NonBlankColumnNameSchema,
  valueKey: NonBlankColumnNameSchema,
});

const RadarChartSchema = object({
  nameKey: NonBlankColumnNameSchema,
  series: KeySeriesArraySchema,
});

const BubbleChartSchema = object({
  series: array(
    looseObject({
      key: NonBlankColumnNameSchema,
      xKey: NonBlankColumnNameSchema,
      sizeKey: NonBlankColumnNameSchema,
    }),
  ).min(1),
});

/**
 * Static Zod schemas checking that a built-in `UiVizConfig` has non-blank
 * column names in every required slot.
 *
 * Used by `UiVizConfigRenderer` before drawing a built-in chart and by
 * `isVizConfigSatisfiedByColumns` when deciding whether a non-chart chat
 * follow-up can keep the active chart.
 */
export const BuiltInVizConfigSchemas = {
  /** Schema for bar, line, and area configs. */
  XYSeries: XYSeriesSchema,

  /** Schema for scatter plot configs. */
  ScatterPlot: ScatterPlotSchema,

  /** Schema for pie chart configs. */
  PieChart: NameValueSchema,

  /** Schema for funnel chart configs. */
  FunnelChart: NameValueSchema,

  /** Schema for radar chart configs. */
  RadarChart: RadarChartSchema,

  /** Schema for bubble chart configs. */
  BubbleChart: BubbleChartSchema,

  /** True when a built-in `UiVizConfig` satisfies its required slots. */
  isSatisfied: (config: Readonly<BuiltInUiVizConfig>): boolean => {
    return match(config)
      .with({ vizType: "table" }, () => {
        return true;
      })
      .with(
        { vizType: "bar" },
        { vizType: "line" },
        { vizType: "area" },
        () => {
          return XYSeriesSchema.safeParse(config).success;
        },
      )
      .with({ vizType: "scatter" }, () => {
        return ScatterPlotSchema.safeParse(config).success;
      })
      .with({ vizType: "pie" }, { vizType: "funnel" }, () => {
        return NameValueSchema.safeParse(config).success;
      })
      .with({ vizType: "radar" }, () => {
        return RadarChartSchema.safeParse(config).success;
      })
      .with({ vizType: "bubble" }, () => {
        return BubbleChartSchema.safeParse(config).success;
      })
      .exhaustive();
  },
};
