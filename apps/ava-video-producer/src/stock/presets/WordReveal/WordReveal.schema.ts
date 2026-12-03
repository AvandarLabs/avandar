import { z } from "zod";
import { WORD_MASKS } from "../../graphics-interface/WordReveal/WordReveal.constants";
import { createLabelSchema } from "../legacy/createLabelSchema";
import { getLegacyWidthFromText } from "../legacy/getLegacyWidthFromText/getLegacyWidthFromText";

/** Strict authored content within the fixed WordReveal layout. */
export const wordRevealInputSchema = _createSchema(true);

/** Strict word collection without historical positional mask width checks. */
export const wordRevealStructuralInputSchema = _createSchema(false);

function _createSchema(withBounds: boolean) {
  return z
    .strictObject({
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
    })
    .superRefine((input, context) => {
      if (!withBounds) {
        return;
      }
      input.words.forEach(({ word }, index) => {
        const mask = WORD_MASKS[index];
        if (!mask) {
          return;
        }
        if (
          getLegacyWidthFromText({ text: word, fontSize: mask.size }) >
          mask.width
        ) {
          context.addIssue({
            code: "custom",
            path: ["words", index, "word"],
            message: "The word cannot fit its fixed authored mask.",
          });
        }
      });
    });
}

/** Schema-inferred content supplied to the renderer. */
export type WordRevealInput = z.output<typeof wordRevealInputSchema>;
