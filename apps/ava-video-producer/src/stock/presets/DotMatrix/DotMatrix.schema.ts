import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Strict authored content within the fixed DotMatrix layout. */
export const dotMatrixInputSchema = _createSchema(true);

/** Strict content without historical geometric admission checks. */
export const dotMatrixStructuralInputSchema = _createSchema(false);

function _createSchema(withBounds: boolean) {
  return z
    .strictObject({
      groups: z
        .array(
          z.strictObject({
            label: createLabelSchema({
              maxLength: 16,
              bounds: withBounds ? { fontSize: 17, width: 124 } : undefined,
            }),
            value: z.number().int().min(0).max(100),
            selected: z.boolean(),
          }),
        )
        .min(1)
        .max(4),
      heading: createLabelSchema({
        maxLength: 52,
        bounds: withBounds ? { fontSize: 31, width: 620 } : undefined,
      }),
      cohortLabel: createLabelSchema({
        maxLength: 24,
        bounds: withBounds ? { fontSize: 15, width: 148 } : undefined,
      }),
      showLegend: z.boolean(),
    })
    .refine(_isCohortValid, {
      path: ["groups"],
      message: "The cohort must contain 1 to 100 authored examples.",
    }) satisfies z.ZodType;
}

/** Schema-inferred content supplied to the renderer. */
export type DotMatrixInput = z.output<typeof dotMatrixInputSchema>;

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
