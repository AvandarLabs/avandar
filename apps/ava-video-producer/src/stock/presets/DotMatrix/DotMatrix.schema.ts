import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

function _isCohortValid(
  input: Readonly<{
    groups: ReadonlyArray<Readonly<{ value: number }>>;
  }>,
): boolean {
  const total = input.groups.reduce((sum, group) => {
    return sum + group.value;
  }, 0);
  return total >= 1 && total <= 100;
}

/** Structural cohort input and its authored group-sum constraint. */
export const dotMatrixInputSchema = z
  .strictObject({
    groups: z
      .array(
        z.strictObject({
          label: createLabelSchema({
            maxLength: 16,
          }),
          value: z.number().int().min(0).max(100),
          selected: z.boolean(),
        }),
      )
      .min(1)
      .max(4),
    heading: createLabelSchema({
      maxLength: 52,
    }),
    cohortLabel: createLabelSchema({
      maxLength: 24,
    }),
    showLegend: z.boolean(),
  })
  .refine(_isCohortValid, {
    path: ["groups"],
    message: "The cohort must contain 1 to 100 authored examples.",
  }) satisfies z.ZodType;

/** Schema-inferred content supplied to the renderer. */
export type DotMatrixInput = z.output<typeof dotMatrixInputSchema>;
