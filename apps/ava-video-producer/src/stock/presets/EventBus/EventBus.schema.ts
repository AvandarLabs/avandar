import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Content shape and character limits without a font-specific width gate. */
export const eventBusStructuralInputSchema = z.strictObject({
  producers: z
    .array(createLabelSchema({ maxLength: 9 }))
    .min(1)
    .max(3),
  subscribers: z
    .array(createLabelSchema({ maxLength: 9 }))
    .min(1)
    .max(3),
  heading: createLabelSchema({
    maxLength: 30,
  }),
  showPackets: z.boolean(),
}) satisfies z.ZodType;

/** Standalone classic validation retains frozen authored width budgets. */
export const eventBusInputSchema = z.strictObject({
  producers: z
    .array(
      createLabelSchema({ maxLength: 9, bounds: { fontSize: 21, width: 100 } }),
    )
    .min(1)
    .max(3),
  subscribers: z
    .array(
      createLabelSchema({ maxLength: 9, bounds: { fontSize: 21, width: 100 } }),
    )
    .min(1)
    .max(3),
  heading: createLabelSchema({
    maxLength: 30,
    bounds: { fontSize: 14, width: 650 },
  }),
  showPackets: z.boolean(),
}) satisfies z.ZodType;

/** Schema-inferred content supplied to the renderer. */
export type EventBusInput = z.output<typeof eventBusInputSchema>;
