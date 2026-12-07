import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Content shape and character limits without a font-specific width gate. */
export const dataPipelineInputSchema: z.ZodObject<
  {
    stages: z.ZodArray<
      z.ZodObject<{ label: z.ZodString; detail: z.ZodString }, z.core.$strict>
    >;
    heading: z.ZodString;
    showProgress: z.ZodBoolean;
  },
  z.core.$strict
> = z.strictObject({
  stages: z
    .array(
      z.strictObject({
        label: createLabelSchema({
          maxLength: 12,
        }),
        detail: createLabelSchema({
          maxLength: 18,
        }),
      }),
    )
    .min(1)
    .max(4),
  heading: createLabelSchema({
    maxLength: 52,
  }),
  showProgress: z.boolean(),
});

/** Schema-inferred content supplied to the renderer. */
export type DataPipelineInput = z.output<typeof dataPipelineInputSchema>;
