import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getPocketInferenceTextSlots } from "./getPocketInferenceTextSlots/getPocketInferenceTextSlots";
import { DEFAULT_INPUT, fixtures } from "./PocketInference.fixtures";
import {
  metadata,
  CONTROLS,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./PocketInference.metadata";
import { inputSchema, SEMANTIC_RULES } from "./PocketInference.schema";
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./PocketInference.schema";
/** Versioned data-only assembly for the named renderer. */
export const pocketInferenceContract = {
  id: "pocket-inference",
  schemaVersion: 1,
  metadataVersion: 2,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata,
  controls: CONTROLS,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getPocketInferenceTextSlots,
  }),
} satisfies StockContract<Input>;
