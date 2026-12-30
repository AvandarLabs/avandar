import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Content shape and limits without a font-specific width gate. */
export const metricCounterInputSchema = z.strictObject({
  value: z.number().int().min(0).max(999999),
  unit: z
    .string()
    .max(8)
    .regex(/^[^\r\n\t]*$/),
  label: createLabelSchema({
    maxLength: 40,
  }),
  bars: z.array(z.number().min(0).max(1)).min(1).max(12),
  showBars: z.boolean(),
}) satisfies z.ZodType;

/** Schema-inferred content supplied to the renderer. */
export type MetricCounterInput = z.output<typeof metricCounterInputSchema>;
