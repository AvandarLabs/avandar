import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getTermLimitedRevenueShareTextSlots } from "./getTermLimitedRevenueShareTextSlots/getTermLimitedRevenueShareTextSlots";
import { DEFAULT_INPUT, fixtures } from "./TermLimitedRevenueShare.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./TermLimitedRevenueShare.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./TermLimitedRevenueShare.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const termLimitedRevenueShareContract = {
  id: "term-limited-revenue-share",
  schemaVersion: 1,
  metadataVersion: 1,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata: METADATA,
  controls,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getTermLimitedRevenueShareTextSlots,
  }),
} satisfies StockContract<Input>;
