import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getSchoolCostSatchelTextSlots } from "./getSchoolCostSatchelTextSlots/getSchoolCostSatchelTextSlots";
import { DEFAULT_INPUT, fixtures } from "./SchoolCostSatchel.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./SchoolCostSatchel.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./SchoolCostSatchel.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free scene contract. */
export const schoolCostSatchelContract = {
  id: "school-cost-satchel",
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
    getSlots: getSchoolCostSatchelTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
