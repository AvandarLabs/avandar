import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Structural content for the stock renderer. */
export const wordRevealInputSchema = z.strictObject({
  words: z
    .array(
      z.strictObject({
        word: createLabelSchema({ maxLength: 6 }),
        accented: z.boolean(),
      }),
    )
    .min(1)
    .max(3),
  showArrow: z.boolean(),
});

/** Schema-inferred content supplied to the renderer. */
export type WordRevealInput = z.output<typeof wordRevealInputSchema>;
