import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getPracticeToWorkSampleTextSlots } from "./getPracticeToWorkSampleTextSlots/getPracticeToWorkSampleTextSlots";
import { DEFAULT_INPUT, fixtures } from "./PracticeToWorkSample.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./PracticeToWorkSample.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./PracticeToWorkSample.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const practiceToWorkSampleContract = {
  id: "practice-to-work-sample",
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
    getSlots: getPracticeToWorkSampleTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
