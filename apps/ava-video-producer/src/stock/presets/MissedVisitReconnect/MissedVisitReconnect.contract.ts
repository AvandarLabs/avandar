import { z } from "zod";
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
export const missedVisitReconnectContract: StockContract<Input> = {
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
  renderTextFit: true,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
};
