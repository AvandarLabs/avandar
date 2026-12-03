import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getHouseholdMarketChoiceTextSlots } from "./getHouseholdMarketChoiceTextSlots/getHouseholdMarketChoiceTextSlots";
import { DEFAULT_INPUT, fixtures } from "./HouseholdMarketChoice.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./HouseholdMarketChoice.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./HouseholdMarketChoice.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const householdMarketChoiceContract = {
  id: "household-market-choice",
  schemaVersion: 1,
  metadataVersion: 1,
  collection: "social-sector",
  loopFrames: 180,
  inputSchema,
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata: METADATA,
  controls,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getHouseholdMarketChoiceTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
