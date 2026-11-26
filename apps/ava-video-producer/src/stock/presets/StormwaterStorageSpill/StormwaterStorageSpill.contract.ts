import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getStormwaterStorageSpillTextSlots } from "./getStormwaterStorageSpillTextSlots/getStormwaterStorageSpillTextSlots";
import { DEFAULT_INPUT, fixtures } from "./StormwaterStorageSpill.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./StormwaterStorageSpill.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./StormwaterStorageSpill.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free contract for the authored study. */
export const stormwaterStorageSpillContract = {
  id: "stormwater-storage-spill",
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
    getSlots: getStormwaterStorageSpillTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
