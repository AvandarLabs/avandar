import { z } from "zod";
import { detail, frame, label, positiveFrames, text } from "../primitives";

/** Bar comparison shot fields used by `shotSchema`. */
export const barComparisonSchema = z.strictObject({
  title: text.max(100).optional(),
  kicker: text.max(160).optional(),
  headingReveal: z
    .strictObject({
      mode: z.enum(["rise", "wipe"]),
      atFrame: frame.optional(),
      staggerFrames: z.number().int().min(0).max(30).optional(),
    })
    .optional(),
  panels: z
    .array(
      z.strictObject({
        value: z.number().finite(),
        precision: z.number().int().min(0).max(6).optional(),
        unit: z.string().max(12).optional(),
        caption: detail.optional(),
        rows: z
          .array(
            z.strictObject({
              label,
              value: z.number().finite().nonnegative(),
              display: z.string().max(24).optional(),
              highlight: z.boolean().optional(),
            }),
          )
          .min(1)
          .max(8),
      }),
    )
    .min(1)
    .max(2),
  revealAtFrame: frame.optional(),
  panelStaggerFrames: z.number().int().min(0).max(30).optional(),
  barEdge: z.enum(["straight", "rough"]).optional(),
  footnote: detail.optional(),
  exit: z
    .strictObject({
      kind: z.literal("erase"),
      atFrame: frame,
      staggerFrames: z.number().min(0).max(4).optional(),
      durationInFrames: positiveFrames.max(30).optional(),
    })
    .optional(),
});
