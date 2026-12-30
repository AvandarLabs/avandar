import { z } from "zod";
import { createLabelSchema } from "../legacy/createLabelSchema";

function _areStatesOrdered(
  input: Readonly<{
    states: ReadonlyArray<Readonly<{ at: number }>>;
  }>,
): boolean {
  return input.states.every((state, index) => {
    return !index || state.at >= input.states[index - 1].at + 12;
  });
}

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
    terminalOutcome: z
      .enum(["success", "neutral"])
      .optional()
      .describe(
        "Success shows a check and completes visible progress. An omitted outcome is neutral.",
      ),
  })
  .refine(_areStatesOrdered, {
    path: ["states"],
    message:
      "States must arrive in authored order at least twelve frames apart.",
  });

/** Schema-inferred content supplied to the renderer. */
export type StatusCycleInput = z.output<typeof statusCycleInputSchema>;
