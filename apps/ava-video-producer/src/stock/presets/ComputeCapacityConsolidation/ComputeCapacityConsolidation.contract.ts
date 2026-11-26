import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import {
  DEFAULT_INPUT,
  fixtures,
} from "./ComputeCapacityConsolidation.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ComputeCapacityConsolidation.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./ComputeCapacityConsolidation.schema";
import { getComputeCapacityConsolidationTextSlots } from "./getComputeCapacityConsolidationTextSlots/getComputeCapacityConsolidationTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free contract for the authored study. */
export const computeCapacityConsolidationContract = {
  id: "compute-capacity-consolidation",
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
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getComputeCapacityConsolidationTextSlots,
  }),
} satisfies StockContract<Input>;
