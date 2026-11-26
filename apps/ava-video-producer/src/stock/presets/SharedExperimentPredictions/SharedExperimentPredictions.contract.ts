import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getSharedExperimentPredictionsTextSlots } from "./getSharedExperimentPredictionsTextSlots/getSharedExperimentPredictionsTextSlots";
import {
  DEFAULT_INPUT,
  fixtures,
} from "./SharedExperimentPredictions.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./SharedExperimentPredictions.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./SharedExperimentPredictions.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const sharedExperimentPredictionsContract = {
  id: "shared-experiment-predictions",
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
    getSlots: getSharedExperimentPredictionsTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
