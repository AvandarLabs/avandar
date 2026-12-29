import { LOCALIZED_KEY_PATTERN } from "@plugin-manifest/strings/getLocalizedTextFromManifestStrings.ts";
import { z } from "zod";

const AI_TOOL_NAME_PATTERN = /^[a-z][A-Za-z0-9]{0,63}$/;
const AI_TOOL_NAME_MESSAGE =
  "must start with a lowercase letter and hold only letters and digits, up to 64 characters";
const AI_TOOL_DESCRIPTION_MAX = 600;
const AI_TOOL_PARAMETER_DESCRIPTION_MAX = 200;
const PLAIN_TEXT_MESSAGE = "must be plain text, not a %key% reference";

function _isPlainText(value: string): boolean {
  return !LOCALIZED_KEY_PATTERN.test(value);
}

const AiToolParameterDescriptionSchema = z
  .string()
  .max(AI_TOOL_PARAMETER_DESCRIPTION_MAX)
  .refine(_isPlainText, PLAIN_TEXT_MESSAGE)
  .optional();

const AiToolPropertySchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("string"),
    description: AiToolParameterDescriptionSchema,
    enum: z.array(z.string()).min(1).optional(),
  }),
  z.strictObject({
    type: z.literal("number"),
    description: AiToolParameterDescriptionSchema,
    enum: z.array(z.number()).min(1).optional(),
  }),
  z.strictObject({
    type: z.literal("boolean"),
    description: AiToolParameterDescriptionSchema,
    enum: z.array(z.boolean()).min(1).optional(),
  }),
]);

const AiToolParametersSchema = z
  .strictObject({
    type: z.literal("object"),
    additionalProperties: z.literal(false),
    required: z.array(z.string()).default([]),
    properties: z.record(z.string(), AiToolPropertySchema),
  })
  .superRefine((parameters, context) => {
    parameters.required.forEach((propertyName, index) => {
      if (!Object.hasOwn(parameters.properties, propertyName)) {
        context.addIssue({
          code: "custom",
          path: ["required", index],
          message: `required entry "${propertyName}" is not a property`,
        });
      }
    });
  });

/**
 * Zod schema for one entry under `contributes.aiTools` in `ava.yaml`.
 * Used by `PluginManifestSchema` to validate declared AI tools.
 */
export const PluginAiToolSchema = z.strictObject({
  name: z.string().regex(AI_TOOL_NAME_PATTERN, AI_TOOL_NAME_MESSAGE),
  description: z
    .string()
    .min(1)
    .max(AI_TOOL_DESCRIPTION_MAX)
    .refine(_isPlainText, PLAIN_TEXT_MESSAGE),
  parameters: AiToolParametersSchema,
});
