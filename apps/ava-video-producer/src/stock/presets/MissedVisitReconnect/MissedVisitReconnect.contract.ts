import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getMissedVisitReconnectTextSlots } from "./getMissedVisitReconnectTextSlots/getMissedVisitReconnectTextSlots";
import { DEFAULT_INPUT, fixtures } from "./MissedVisitReconnect.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./MissedVisitReconnect.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./MissedVisitReconnect.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free typed content contract. */
export const missedVisitReconnectContract = {
  id: "missed-visit-reconnect",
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
    getSlots: getMissedVisitReconnectTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
