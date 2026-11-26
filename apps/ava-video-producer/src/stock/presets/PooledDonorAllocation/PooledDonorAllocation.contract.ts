import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getPooledDonorAllocationTextSlots } from "./getPooledDonorAllocationTextSlots/getPooledDonorAllocationTextSlots";
import { DEFAULT_INPUT, fixtures } from "./PooledDonorAllocation.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./PooledDonorAllocation.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./PooledDonorAllocation.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const pooledDonorAllocationContract = {
  id: "pooled-donor-allocation",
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
    getSlots: getPooledDonorAllocationTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
