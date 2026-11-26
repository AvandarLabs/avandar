import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { DEFAULT_INPUT, fixtures } from "./AquiferAllocationBalance.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./AquiferAllocationBalance.metadata";
import { inputSchema, SEMANTIC_RULES } from "./AquiferAllocationBalance.schema";
import { getAquiferAllocationBalanceTextSlots } from "./getAquiferAllocationBalanceTextSlots/getAquiferAllocationBalanceTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./AquiferAllocationBalance.schema";
/** Versioned renderer-free contract for the named scene. */
export const aquiferAllocationBalanceContract = {
  id: "aquifer-allocation-balance",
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
    getSlots: getAquiferAllocationBalanceTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
