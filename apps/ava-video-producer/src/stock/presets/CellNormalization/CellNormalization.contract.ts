import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { DEFAULT_INPUT, fixtures } from "./CellNormalization.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./CellNormalization.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./CellNormalization.schema";
import { getCellNormalizationTextSlots } from "./getCellNormalizationTextSlots/getCellNormalizationTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete versioned content contract, without renderer dependencies. */
export const cellNormalizationContract = {
  id: "cell-normalization",
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getCellNormalizationTextSlots,
  }),
  schemaVersion: 1,
  metadataVersion: 2,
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
