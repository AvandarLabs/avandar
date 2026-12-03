import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getRepeatingBlocksToTableTextSlots } from "./getRepeatingBlocksToTableTextSlots/getRepeatingBlocksToTableTextSlots";
import { DEFAULT_INPUT, fixtures } from "./RepeatingBlocksToTable.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./RepeatingBlocksToTable.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./RepeatingBlocksToTable.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free versioned authored-content contract. */
export const repeatingBlocksToTableContract = {
  id: "repeating-blocks-to-table",
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getRepeatingBlocksToTableTextSlots,
  }),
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
} satisfies StockContract<Input>;
