import { z } from "zod";

/** Validates chat requests without exposing conversation data in errors. */
export const AgentStreamRequestBodySchema = z
  .object({
    model: z.looseObject({ id: z.string() }),
    context: z.looseObject({
      messages: z.array(z.unknown()),
      // Optional: when omitted, aliases follow all workspace datasets.
      conversationDatasetIds: z
        .array(z.uuid())
        .refine(
          (ids) => {
            const uniqueIds = new Set(
              ids.map((id) => {
                return id.toLowerCase();
              }),
            );
            return uniqueIds.size === ids.length;
          },
          { error: "Conversation dataset IDs must be unique" },
        )
        .optional(),
    }),
    options: z
      .looseObject({
        reasoning: z.enum(["minimal", "low", "medium"]).optional(),
        sessionId: z.string().max(100).optional(),
        temperature: z.number().min(0).max(1).optional(),
        maxTokens: z.number().int().positive().optional(),
      })
      .optional(),
  })
  .meta({ privateBody: true });
