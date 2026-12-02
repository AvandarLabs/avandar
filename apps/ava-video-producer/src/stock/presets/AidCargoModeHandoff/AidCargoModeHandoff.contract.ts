import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { DEFAULT_INPUT, fixtures } from "./AidCargoModeHandoff.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./AidCargoModeHandoff.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./AidCargoModeHandoff.schema";
import { getAidCargoModeHandoffTextSlots } from "./getAidCargoModeHandoffTextSlots/getAidCargoModeHandoffTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const aidCargoModeHandoffContract = {
  id: "aid-cargo-mode-handoff",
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
    isRenderDriven: true,
    getSlots: getAidCargoModeHandoffTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
