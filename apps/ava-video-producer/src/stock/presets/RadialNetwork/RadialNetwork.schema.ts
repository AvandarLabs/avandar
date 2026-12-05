import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Font-independent content semantics for themed RadialNetwork validation. */
export const radialNetworkInputSchema = z.strictObject({
  hub: z.strictObject({
    label: createLabelSchema({
      maxLength: 24,
    }),
    detail: createLabelSchema({
      maxLength: 24,
    }),
  }),
  spokes: z
    .array(
      createLabelSchema({
        maxLength: 12,
      }),
    )
    .min(1)
    .max(8),
  showOrbit: z.boolean(),
});

/** Schema-inferred content supplied to the renderer. */
export type RadialNetworkInput = z.output<typeof radialNetworkInputSchema>;
