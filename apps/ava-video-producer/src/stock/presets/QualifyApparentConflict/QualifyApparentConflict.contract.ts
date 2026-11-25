import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getQualifyApparentConflictTextSlots } from "./getQualifyApparentConflictTextSlots/getQualifyApparentConflictTextSlots";
import { DEFAULT_INPUT, fixtures } from "./QualifyApparentConflict.fixtures";
import {
  METADATA,
  CONTROLS,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./QualifyApparentConflict.metadata";
import { inputSchema, SEMANTIC_RULES } from "./QualifyApparentConflict.schema";
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./QualifyApparentConflict.schema";
/** Complete versioned content contract, independent of renderer imports. */
export const qualifyApparentConflictContract = {
  id: "qualify-apparent-conflict",
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getQualifyApparentConflictTextSlots,
  }),
  schemaVersion: 1,
  metadataVersion: 2,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata: METADATA,
  controls: CONTROLS,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
