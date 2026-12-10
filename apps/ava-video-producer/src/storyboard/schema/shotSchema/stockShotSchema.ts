import { z } from "zod";
import {
  stockRequestEnvelopeSchema,
  stockRequestSchema,
  type ResolvedStockRequest,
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
 * The strict `stock` shot: an optional heading over one stock request, whose
 * validation issues are forwarded at their own paths. `shotSchema` lists it
 * among the storyboard scenes.
 */
export const stockShotSchema: StockShotSchema = z.strictObject({
  ...shotBase,
  scene: z.literal("stock"),
  props: stockRequestEnvelopeSchema
    .extend(heading)
    .transform((props, context): StockShotProps => {
      const { title, kicker, ...request } = props;
      const result = stockRequestSchema.safeParse(request);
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
