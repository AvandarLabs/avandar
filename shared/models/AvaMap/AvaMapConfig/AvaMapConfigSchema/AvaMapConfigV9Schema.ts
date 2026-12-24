import { z } from "zod";
import { uuidType } from "$/lib/zodHelpers.ts";
import {
  SingleColorSpecSchema,
  StrokeSpecSchema,
} from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigV1Schema.ts";
import {
  CircleSymbologySchema,
  FillSymbologySchema,
  LineSymbologySchema,
  ProportionalSymbolSchema,
} from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigV2Schema.ts";
import {
  V7AggregateOnlyLayerSchema,
  V7StandardLayerSchema,
} from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigV7Schema.ts";
import { AvaMapConfigV8Schema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigV8Schema.ts";
import { MAX_CATEGORICAL_CLASSES } from "$/models/AvaMap/MapLayer/MapLayer.ts";

const [
  V9SingleColorSpecSchema,
  V9LegacyCategoricalSchema,
  V9GraduatedColorSpecSchema,
] = V7AggregateOnlyLayerSchema.shape.symbology.shape.color.options;

const V9CategoricalColorSpecSchema = V9LegacyCategoricalSchema.extend({
  categories: z
    .array(
      z.strictObject({
        value: z.string(),
        color: z.string(),
        label: z.string(),
      }),
    )
    .max(MAX_CATEGORICAL_CLASSES)
    .readonly(),
}).strict();

const V9ColorSpecSchema = z.discriminatedUnion("type", [
  V9SingleColorSpecSchema,
  V9CategoricalColorSpecSchema,
  V9GraduatedColorSpecSchema,
]);

const V9FillSymbologySchema = FillSymbologySchema.extend({
  color: V9ColorSpecSchema,
}).strict();

const V9SymbologySchema = z.discriminatedUnion("type", [
  CircleSymbologySchema.extend({ color: V9ColorSpecSchema }).strict(),
  ProportionalSymbolSchema.extend({ color: V9ColorSpecSchema }).strict(),
  LineSymbologySchema.extend({ color: V9ColorSpecSchema }).strict(),
  V9FillSymbologySchema,
  z.strictObject({
    type: z.literal("cluster"),
    radiusPx: z.number(),
    color: SingleColorSpecSchema,
    stroke: StrokeSpecSchema,
  }),
  z.strictObject({
    type: z.literal("heatmap"),
    radiusPx: z.number(),
    weight: uuidType<"QueryColumn">().optional(),
    ramp: z.array(z.string()).readonly(),
  }),
]);

/** Version 9 layer with full point, line, and polygon symbology. */
export const V9StandardLayerSchema = V7StandardLayerSchema.extend({
  symbology: V9SymbologySchema,
}).strict();

/** Version 9 layer restricted to aggregate-only fill paint. */
export const V9AggregateOnlyLayerSchema = V7AggregateOnlyLayerSchema.extend({
  symbology: V9FillSymbologySchema,
}).strict();

/**
 * Version 9 layer: categorical color specs allow up to
 * `MAX_CATEGORICAL_CLASSES` persisted categories.
 */
export const AvaMapConfigV9LayerSchema = z.union([
  V9StandardLayerSchema,
  V9AggregateOnlyLayerSchema,
]);

/** Version 9 persisted map configuration. */
export const AvaMapConfigV9Schema = AvaMapConfigV8Schema.extend({
  version: z.literal(9),
  layers: z.array(AvaMapConfigV9LayerSchema).readonly(),
}).strict();
