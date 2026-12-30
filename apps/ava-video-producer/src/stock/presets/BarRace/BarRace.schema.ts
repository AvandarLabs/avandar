import { z } from "zod";
import { contentColorSchema } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { createLabelSchema } from "../legacy/createLabelSchema";

function _refineBarRanks(
  input: { bars: Array<{ from: number; to: number }> },
  context: z.RefinementCtx,
): void {
  (["from", "to"] as const).forEach((field) => {
    const ranks = input.bars.map((bar) => {
      return bar[field];
    });
    if (
      new Set(ranks).size !== ranks.length ||
      ranks.some((rank) => {
        return rank >= input.bars.length;
      })
    ) {
      context.addIssue({
        code: "custom",
        path: ["bars"],
        message: "Each period needs one distinct rank per authored bar.",
      });
    }
  });
}

/** Content shape and limits without a font-specific width gate. */
export const barRaceInputSchema = z
  .strictObject({
    bars: z
      .array(
        z.strictObject({
          label: createLabelSchema({
            maxLength: 12,
          }),
          start: z.number().min(0).max(100),
          end: z.number().min(0).max(100),
          from: z.number().int().min(0).max(3),
          to: z.number().int().min(0).max(3),
          /** The first bar ignores it and always takes the accent. */
          color: contentColorSchema,
        }),
      )
      .min(1)
      .max(4),
    heading: createLabelSchema({
      maxLength: 52,
    }),
    showLegend: z.boolean(),
  })
  .superRefine(_refineBarRanks) satisfies z.ZodType;

/** Schema-inferred content supplied to the renderer. */
export type BarRaceInput = z.output<typeof barRaceInputSchema>;
