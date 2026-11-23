import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getQueueTextSlots } from "./getQueueTextSlots";
import { DEFAULT_INPUT, fixtures } from "./QueueRelief.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./QueueRelief.metadata";
import { inputSchema, SEMANTIC_RULES, type Input } from "./QueueRelief.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete versioned content contract independent of rendering modules. */
export const queueReliefContract = {
  id: "queue-relief",
  schemaVersion: 1,
  metadataVersion: 1,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getQueueTextSlots,
  }),
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata: METADATA,
  controls,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
