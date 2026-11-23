import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Strict authored content within the fixed StatusCycle layout. */
export const statusCycleInputSchema = _createSchema(true);

/** Strict content without historical geometric admission checks. */
export const statusCycleStructuralInputSchema = _createSchema(false);

function _createSchema(withBounds: boolean) {
  return z
    .strictObject({
      states: z
        .array(
          z.strictObject({
            label: createLabelSchema({
              maxLength: 14,
              bounds: withBounds ? { fontSize: 37, width: 398 } : undefined,
            }),
            detail: createLabelSchema({
              maxLength: 30,
              bounds: withBounds ? { fontSize: 18, width: 398 } : undefined,
            }),
            at: z.number().int().min(12).max(135),
          }),
        )
        .min(2)
        .max(3),
      showProgress: z.boolean(),
    })
    .refine(_areStatesOrdered, {
      path: ["states"],
      message:
        "States must arrive in authored order at least twelve frames apart.",
    });
}

/** Schema-inferred content supplied to the renderer. */
export type StatusCycleInput = z.output<typeof statusCycleInputSchema>;

function _areStatesOrdered(
  input: Readonly<{
    states: ReadonlyArray<Readonly<{ at: number }>>;
  }>,
): boolean {
  return input.states.every((state, index) => {
    return !index || state.at >= input.states[index - 1].at + 12;
  });
}
