import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getOutreachHouseholdRevisitsTextSlots } from "./getOutreachHouseholdRevisitsTextSlots/getOutreachHouseholdRevisitsTextSlots";
import { DEFAULT_INPUT, fixtures } from "./OutreachHouseholdRevisits.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./OutreachHouseholdRevisits.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./OutreachHouseholdRevisits.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const outreachHouseholdRevisitsContract = {
  id: "outreach-household-revisits",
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
    getSlots: getOutreachHouseholdRevisitsTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
