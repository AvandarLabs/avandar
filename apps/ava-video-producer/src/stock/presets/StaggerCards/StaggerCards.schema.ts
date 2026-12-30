import { z } from "zod";
import { contentColorSchema } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Structural content for the stock renderer. */
export const staggerCardsInputSchema = z.strictObject({
  cards: z
    .array(
      z.strictObject({
        label: createLabelSchema({
          maxLength: 14,
        }),
        detail: createLabelSchema({
          maxLength: 24,
        }),
        color: contentColorSchema,
      }),
    )
    .min(1)
    .max(6),
  heading: createLabelSchema({
    maxLength: 52,
  }),
  showChecks: z.boolean(),
});

/** Schema-inferred content supplied to the renderer. */
export type StaggerCardsInput = z.output<typeof staggerCardsInputSchema>;
