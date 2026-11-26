import { makeStockJsonSchemaFromZodSchema } from "../../contracts/makeStockJsonSchemaFromZodSchema/makeStockJsonSchemaFromZodSchema";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getGisLayerIntersectionTallyTextSlots } from "./getGisLayerIntersectionTallyTextSlots/getGisLayerIntersectionTallyTextSlots";
import { DEFAULT_INPUT, fixtures } from "./GisLayerIntersectionTally.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./GisLayerIntersectionTally.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./GisLayerIntersectionTally.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const gisLayerIntersectionTallyContract = {
  id: "gis-layer-intersection-tally",
  schemaVersion: 1,
  metadataVersion: 1,
  collection: "social-sector",
  loopFrames: 180,
  inputSchema,
  jsonSchema: makeStockJsonSchemaFromZodSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata: METADATA,
  controls,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getGisLayerIntersectionTallyTextSlots,
  }),
} satisfies StockContract<Input>;
