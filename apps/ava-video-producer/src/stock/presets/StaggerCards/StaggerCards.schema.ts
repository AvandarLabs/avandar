import { z } from "zod";
import { contentColorSchema } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Strict authored content within the fixed StaggerCards layout. */
export const staggerCardsInputSchema = _createSchema(true);

/** Strict content without historical geometric admission checks. */
export const staggerCardsStructuralInputSchema = _createSchema(false);

function _createSchema(withBounds: boolean) {
  return z.strictObject({
    cards: z
      .array(
        z.strictObject({
          label: createLabelSchema({
            maxLength: 14,
            bounds: withBounds ? { fontSize: 26, width: 214 } : undefined,
          }),
          detail: createLabelSchema({
            maxLength: 24,
            bounds: withBounds ? { fontSize: 16, width: 190 } : undefined,
          }),
          color: contentColorSchema,
        }),
      )
      .min(1)
      .max(6),
    heading: createLabelSchema({
      maxLength: 52,
      bounds: withBounds ? { fontSize: 31, width: 832 } : undefined,
    }),
    showChecks: z.boolean(),
  });
}

/** Schema-inferred content supplied to the renderer. */
export type StaggerCardsInput = z.output<typeof staggerCardsInputSchema>;
