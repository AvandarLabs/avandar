import type { TextSlot } from "./stockTextLayout.types";
import type {
  StockTextLayoutContract,
  StockTextSlotContext,
} from "./StockTextLayoutContract.types";
import type { z } from "zod";

/**
 * Pairs a structural schema with its typed slot producer. The public producer
 * accepts raw input and validates it, so heterogeneous registries retain the
 * schema/output relationship without widening a typed callback's input.
 */
export function createStockTextLayoutContract<Input>({
  structuralSchema,
  getSlots,
  isRenderDriven,
}: Readonly<{
  structuralSchema: z.ZodType<Input>;
  getSlots: (context: StockTextSlotContext<Input>) => readonly TextSlot[];
  isRenderDriven?: boolean;
}>): StockTextLayoutContract<Input> {
  return {
    structuralSchema,
    isRenderDriven,
    getSlots: (context) => {
      return getSlots({
        ...context,
        input: structuralSchema.parse(context.input),
      });
    },
  };
}
