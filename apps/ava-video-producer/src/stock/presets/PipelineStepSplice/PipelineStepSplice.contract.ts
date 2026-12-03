import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getPipelineStepSpliceTextSlots } from "./getPipelineStepSpliceTextSlots/getPipelineStepSpliceTextSlots";
import { DEFAULT_INPUT, fixtures } from "./PipelineStepSplice.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./PipelineStepSplice.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./PipelineStepSplice.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete versioned content contract, without renderer dependencies. */
export const pipelineStepSpliceContract = {
  id: "pipeline-step-splice",
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getPipelineStepSpliceTextSlots,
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
