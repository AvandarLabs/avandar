import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Content shape and limits without a font-specific width gate. */
export const terminalTypeInputSchema = z.strictObject({
  command: createLabelSchema({
    maxLength: 54,
  }),
  steps: z
    .array(
      z.strictObject({
        text: createLabelSchema({
          maxLength: 46,
        }),
        detail: createLabelSchema({
          maxLength: 4,
        }),
      }),
    )
    .min(1)
    .max(3),
  response: createLabelSchema({
    maxLength: 60,
  }),
  title: createLabelSchema({
    maxLength: 40,
  }),
  showCaret: z.boolean(),
}) satisfies z.ZodType;

/** Schema-inferred content supplied to the renderer. */
export type TerminalTypeInput = z.output<typeof terminalTypeInputSchema>;
