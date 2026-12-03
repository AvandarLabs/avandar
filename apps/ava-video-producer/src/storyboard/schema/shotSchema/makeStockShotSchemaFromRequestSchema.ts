import { z } from "zod";
import {
  stockRequestEnvelopeSchema,
  type ResolvedStockRequest,
  type stockRequestSchema,
  type stockRequestStructureSchema,
} from "../../../stock/contracts/stockRequestSchema/stockRequestSchema";
import { frame, id, positiveFrames, text } from "../primitives";
import { shotTransitionSchema } from "../shotTransitionSchema";
import { shotThemeSchema } from "../themeSchema";

const heading = {
  title: text.max(100).optional(),
  kicker: text.max(160).optional(),
};

const shotBase = {
  id,
  durationInFrames: positiveFrames.max(2700),
  transitionInFrames: frame.max(60).default(18),
  transition: shotTransitionSchema.optional(),
  theme: shotThemeSchema.optional(),
  note: text.optional(),
};

type StockEnvelopeWithHeading = ReturnType<
  typeof stockRequestEnvelopeSchema.extend<typeof heading>
>;

type StockShotProps = ResolvedStockRequest & {
  title?: string;
  kicker?: string;
};

type StockShotSchema = z.ZodObject<
  typeof shotBase & {
    scene: z.ZodLiteral<"stock">;
    props: z.ZodPipe<
      StockEnvelopeWithHeading,
      z.ZodTransform<StockShotProps, z.output<StockEnvelopeWithHeading>>
    >;
  },
  z.core.$strict
>;

/**
 * Builds a strict stock shot schema from a stock request schema, forwarding
 * validation issues from the inner request parser. Used by `shotSchema` and
 * `shotStructureSchema` to validate stock shots in strict and structural modes.
 */
export function makeStockShotSchemaFromRequestSchema(
  stockSchema: typeof stockRequestSchema | typeof stockRequestStructureSchema,
): StockShotSchema {
  return z.strictObject({
    ...shotBase,
    scene: z.literal("stock"),
    props: stockRequestEnvelopeSchema
      .extend(heading)
      .transform((props, context): StockShotProps => {
        const { title, kicker, ...request } = props;
        const result = stockSchema.safeParse(request);
        if (!result.success) {
          result.error.issues.forEach((issue) => {
            return context.addIssue({ ...issue });
          });
          return z.NEVER;
        }
        return {
          ...result.data,
          ...(title === undefined ? {} : { title }),
          ...(kicker === undefined ? {} : { kicker }),
        };
      }),
  });
}
