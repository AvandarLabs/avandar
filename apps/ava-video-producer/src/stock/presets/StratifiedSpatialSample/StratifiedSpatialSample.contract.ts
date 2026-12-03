import { makeStockJsonSchemaFromZodSchema } from "../../contracts/makeStockJsonSchemaFromZodSchema/makeStockJsonSchemaFromZodSchema";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getStratifiedSpatialSampleTextSlots } from "./getStratifiedSpatialSampleTextSlots/getStratifiedSpatialSampleTextSlots";
import { controls } from "./StratifiedSpatialSample.controls";
import { defaultInput, fixtures } from "./StratifiedSpatialSample.fixtures";
import {
  METADATA,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./StratifiedSpatialSample.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./StratifiedSpatialSample.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content and editing contract. */
export const stratifiedSpatialSampleContract = {
  id: "stratified-spatial-sample",
  schemaVersion: 1,
  metadataVersion: 1,
  collection: "social-sector",
  loopFrames: 180,
  inputSchema,
  jsonSchema: makeStockJsonSchemaFromZodSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput,
  fixtures,
  metadata: METADATA,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getStratifiedSpatialSampleTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  controls,
} satisfies StockContract<Input>;
