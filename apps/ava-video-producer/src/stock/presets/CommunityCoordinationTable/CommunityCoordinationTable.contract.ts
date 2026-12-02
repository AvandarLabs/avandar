import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { DEFAULT_INPUT, fixtures } from "./CommunityCoordinationTable.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./CommunityCoordinationTable.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./CommunityCoordinationTable.schema";
import { getCommunityCoordinationTableTextSlots } from "./getCommunityCoordinationTableTextSlots/getCommunityCoordinationTableTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free authored content contract. */
export const communityCoordinationTableContract = {
  id: "community-coordination-table",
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
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    isRenderDriven: true,
    getSlots: getCommunityCoordinationTableTextSlots,
  }),
} satisfies StockContract<Input>;
