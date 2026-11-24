import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { DEFAULT_INPUT, fixtures } from "./ExpectationOverlayCheck.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ExpectationOverlayCheck.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./ExpectationOverlayCheck.schema";
import { getExpectationTextSlots } from "./getExpectationTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const expectationOverlayCheckContract = {
  id: "expectation-overlay-check",
  schemaVersion: 1,
  metadataVersion: 1,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getExpectationTextSlots,
  }),
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata: METADATA,
  controls,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
