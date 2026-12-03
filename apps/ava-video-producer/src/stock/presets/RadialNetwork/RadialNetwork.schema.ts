import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Font-independent content semantics for themed RadialNetwork validation. */
export const radialNetworkStructuralInputSchema = z.strictObject({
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

/** Strict authored content within the fixed RadialNetwork layout. */
export const radialNetworkInputSchema = z.strictObject({
  hub: z.strictObject({
    label: createLabelSchema({
      maxLength: 24,
      bounds: { fontSize: 25, width: 116 },
    }),
    detail: createLabelSchema({
      maxLength: 24,
      bounds: { fontSize: 12, width: 116 },
    }),
  }),
  spokes: z
    .array(
      createLabelSchema({
        maxLength: 12,
        bounds: { fontSize: 18, width: 140 },
      }),
    )
    .min(1)
    .max(8),
  showOrbit: z.boolean(),
});

/** Schema-inferred content supplied to the renderer. */
export type RadialNetworkInput = z.output<typeof radialNetworkInputSchema>;
