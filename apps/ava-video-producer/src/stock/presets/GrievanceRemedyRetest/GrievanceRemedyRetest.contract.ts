import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getGrievanceRemedyRetestTextSlots } from "./getGrievanceRemedyRetestTextSlots/getGrievanceRemedyRetestTextSlots";
import { controls } from "./GrievanceRemedyRetest.controls";
import { DEFAULT_INPUT, fixtures } from "./GrievanceRemedyRetest.fixtures";
import {
  METADATA,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./GrievanceRemedyRetest.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./GrievanceRemedyRetest.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free authored content contract. */
export const grievanceRemedyRetestContract = {
  id: "grievance-remedy-retest",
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
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  controls,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getGrievanceRemedyRetestTextSlots,
  }),
} satisfies StockContract<Input>;
