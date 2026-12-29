import { z } from "zod";
import { contentColorSchema } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Content shape and character limits without a font-specific width gate. */
export const sourceMergeInputSchema: z.ZodObject<
  {
    sources: z.ZodArray<
      z.ZodObject<
        {
          name: z.ZodString;
          kind: z.ZodString;
          color: typeof contentColorSchema;
        },
        z.core.$strict
      >
    >;
    destination: z.ZodObject<
      { label: z.ZodString; detail: z.ZodString },
      z.core.$strict
    >;
    showPackets: z.ZodBoolean;
  },
  z.core.$strict
> = z.strictObject({
  sources: z
    .array(
      z.strictObject({
        name: createLabelSchema({
          maxLength: 12,
        }),
        kind: createLabelSchema({
          maxLength: 3,
        }),
        /** The second source ignores it and always takes the accent. */
        color: contentColorSchema,
      }),
    )
    .min(1)
    .max(3),
  destination: z.strictObject({
    label: createLabelSchema({
      maxLength: 20,
    }),
    detail: createLabelSchema({
      maxLength: 24,
    }),
  }),
  showPackets: z.boolean(),
});

/** Schema-inferred content supplied to the renderer. */
export type SourceMergeInput = z.output<typeof sourceMergeInputSchema>;
