import { z } from "zod";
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
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free contract for the authored study. */
export const computeCapacityConsolidationContract: StockContract<Input> = {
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
  renderTextFit: true,
};
