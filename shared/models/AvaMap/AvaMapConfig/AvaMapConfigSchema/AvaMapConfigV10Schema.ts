import { z } from "zod";
import {
  AvaMapConfigV9Schema,
  V9AggregateOnlyLayerSchema,
  V9StandardLayerSchema,
} from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigV9Schema.ts";

/** A layer's choice to fan out points that share one location. */
const SpreadsStackedPointsSchema = z.boolean().optional();

/** Version 10 layer with full point, line, and polygon symbology. */
export const V10StandardLayerSchema = V9StandardLayerSchema.extend({
  spreadsStackedPoints: SpreadsStackedPointsSchema,
}).strict();

/**
 * Version 10 layer restricted to aggregate-only fill paint. It draws no
 * points to fan out, but it accepts the choice so that changing a layer's
 * sensitivity never drops it.
 */
export const V10AggregateOnlyLayerSchema = V9AggregateOnlyLayerSchema.extend({
  spreadsStackedPoints: SpreadsStackedPointsSchema,
}).strict();

/**
 * Version 10 layer: any layer may record whether it fans out points that
 * share one location.
 */
export const AvaMapConfigV10LayerSchema = z.union([
  V10StandardLayerSchema,
  V10AggregateOnlyLayerSchema,
]);

/** Version 10 persisted map configuration. */
export const AvaMapConfigV10Schema = AvaMapConfigV9Schema.extend({
  version: z.literal(10),
  layers: z.array(AvaMapConfigV10LayerSchema).readonly(),
}).strict();
