import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

/** Structural content for the stock renderer. */
export const statusCycleInputSchema = z
  .strictObject({
    states: z
      .array(
        z.strictObject({
          label: createLabelSchema({
            maxLength: 14,
          }),
          detail: createLabelSchema({
            maxLength: 30,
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
