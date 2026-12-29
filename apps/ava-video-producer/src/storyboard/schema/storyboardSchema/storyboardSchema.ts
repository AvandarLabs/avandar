import { storyboardStructureSchema } from "./storyboardStructureSchema";
import { validateStoryboard } from "./validateStoryboard/validateStoryboard";
import type { StoryboardValidationOptions } from "./validateStoryboard/storyboardValidation.types";
import type { z } from "zod";

/** A single source for film order, graphics, narration text, and cue timing. */
export const storyboardSchema = storyboardStructureSchema.superRefine(
  (plan, context) => {
    validateStoryboard(plan, context);
  },
);

/** The validated storyboard document shape. */
export type Storyboard = z.infer<typeof storyboardSchema>;

/** One shot in a validated storyboard document. */
export type Shot = Storyboard["shots"][number];

/**
 * Builds a storyboard validator bound to an effective resolved theme, or
 * Classic validation when options are omitted. The bound theme drives the
 * caption band, the 1600 by 840 continuity stage and transition timing.
 * Stage and caption text fit are checked by `getStoryboardTextFitReport`,
 * which every caller that binds a theme runs first.
 */
export function makeStoryboardSchemaFromOptions(
  options?: Readonly<StoryboardValidationOptions>,
): z.ZodType<Storyboard> {
  return storyboardStructureSchema.superRefine((plan, context) => {
    validateStoryboard(plan, context, options);
  });
}

/**
 * Parses and validates a storyboard in its effective theme. Stage text fit is
 * not checked here: `getStoryboardTextFitReport` reports it per field.
 */
export function parseStoryboard({
  input,
  ...options
}: Readonly<StoryboardValidationOptions & { input: unknown }>): Storyboard {
  return makeStoryboardSchemaFromOptions(options).parse(input);
}

/** Safely validates a storyboard in its effective theme. */
export function safeParseStoryboard({
  input,
  ...options
}: Readonly<
  StoryboardValidationOptions & { input: unknown }
>): z.ZodSafeParseResult<Storyboard> {
  return makeStoryboardSchemaFromOptions(options).safeParse(input);
}

export { storyboardStructureSchema };
export type { StoryboardValidationOptions } from "./validateStoryboard/storyboardValidation.types";
