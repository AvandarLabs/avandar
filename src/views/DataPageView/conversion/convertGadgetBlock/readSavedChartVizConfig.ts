import { isPlainObject } from "@avandar/utils";
import { z } from "zod";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson";
import {
  AvaPluginVizConfigSchema,
  UiPluginVizConfigSchema,
} from "$/models/vizs/AvaPluginVizConfig/PluginVizConfigSchemas/PluginVizConfigSchemas";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { Json } from "$/types/database.types";

const AxisStyleSchema = z.object({
  label: z.string().optional(),
  labelColor: z.string().optional(),
  tickColor: z.string().optional(),
  hide: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  tickInterval: z.number().optional(),
  tickAngle: z.number().optional(),
});

const ChartStyleSchema = z.object({
  xAxis: AxisStyleSchema.optional(),
  yAxis: AxisStyleSchema.optional(),
  grid: z
    .object({
      color: z.string().optional(),
      horizontal: z.boolean().optional(),
      vertical: z.boolean().optional(),
    })
    .optional(),
  legend: z
    .object({ position: z.enum(["top", "bottom", "left", "right"]).optional() })
    .optional(),
});

const SeriesFields = {
  key: z.string(),
  label: z.string().optional(),
  color: z.string().optional(),
};
const LineAppearanceFields = {
  curveType: z.enum(["linear", "natural", "monotone", "step"]).optional(),
  strokeWidth: z.number().optional(),
  withDots: z.boolean().optional(),
};
const XYSeriesSchema = z.discriminatedUnion("renderAs", [
  z.object({
    ...SeriesFields,
    renderAs: z.literal("bar"),
    fillOpacity: z.number().optional(),
    stackId: z.string().optional(),
  }),
  z.object({
    ...SeriesFields,
    ...LineAppearanceFields,
    renderAs: z.literal("line"),
  }),
  z.object({
    ...SeriesFields,
    ...LineAppearanceFields,
    renderAs: z.literal("area"),
    fillOpacity: z.number().optional(),
  }),
]);
const XYHostFields = {
  xAxisKey: z.string().optional(),
  series: z.array(XYSeriesSchema),
  withLegend: z.boolean().optional(),
  chartStyle: ChartStyleSchema.optional(),
};
const NameValueFields = {
  nameKey: z.string().optional(),
  valueKey: z.string().optional(),
  seriesColors: z.record(z.string(), z.string()).optional(),
};

const BUILT_IN_SCHEMAS: Readonly<
  Record<Exclude<AvaVizConfig.T["vizType"], "plugin">, z.ZodType>
> = {
  table: z.object({}),
  bar: z.object({
    ...XYHostFields,
    layout: z.enum(["group", "stack", "percent"]).optional(),
    barGap: z.enum(["default", "none"]).optional(),
  }),
  line: z.object(XYHostFields),
  area: z.object({
    ...XYHostFields,
    layout: z.enum(["default", "stacked", "percent", "split"]).optional(),
  }),
  scatter: z.object({
    series: z.array(z.object({ ...SeriesFields, xKey: z.string() })),
    chartStyle: ChartStyleSchema.optional(),
  }),
  bubble: z.object({
    series: z.array(
      z.object({ ...SeriesFields, xKey: z.string(), sizeKey: z.string() }),
    ),
    chartStyle: ChartStyleSchema.optional(),
  }),
  radar: z.object({
    nameKey: z.string().optional(),
    series: z.array(
      z.object({
        ...SeriesFields,
        strokeWidth: z.number().optional(),
        fillOpacity: z.number().optional(),
      }),
    ),
    withLegend: z.boolean().optional(),
    chartStyle: ChartStyleSchema.optional(),
  }),
  pie: z.object({
    ...NameValueFields,
    isDonut: z.boolean().optional(),
    withLabels: z.boolean().optional(),
    labelsType: z.enum(["value", "percent"]).optional(),
  }),
  funnel: z.object(NameValueFields),
};

/**
 * Reads the saved visualization settings for `convertGadgetBlock`. A readable
 * chart may still need its query result to fill empty axes and series.
 */
export function readSavedChartVizConfig(
  options: Readonly<{ value: unknown; isIdKeyed: boolean }>,
): Json | undefined {
  const { value, isIdKeyed } = options;
  if (!isPlainObject(value) || !DataPageJson.isJsonValue(value)) {
    return undefined;
  }

  const { vizType } = value;
  if (typeof vizType !== "string") {
    return undefined;
  }
  const schema: z.ZodType | undefined =
    vizType === "plugin"
      ? isIdKeyed
        ? AvaPluginVizConfigSchema
        : UiPluginVizConfigSchema
      : Object.hasOwn(BUILT_IN_SCHEMAS, vizType)
        ? BUILT_IN_SCHEMAS[vizType as keyof typeof BUILT_IN_SCHEMAS]
        : undefined;

  // Keep all saved fields and omit the undefined keys JSON cannot store.
  return schema?.safeParse(value).success
    ? JSON.parse(JSON.stringify(value))
    : undefined;
}
