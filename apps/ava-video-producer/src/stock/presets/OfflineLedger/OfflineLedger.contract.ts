import { z } from "zod";
import { DEFAULT_INPUT, fixtures } from "./OfflineLedger.fixtures";
import {
  metadata,
  CONTROLS,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./OfflineLedger.metadata";
import { inputSchema, SEMANTIC_RULES } from "./OfflineLedger.schema";
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./OfflineLedger.schema";
/** Versioned data-only assembly for the named renderer. */
export const offlineLedgerContract: StockContract<Input> = {
  id: "offline-ledger",
  schemaVersion: 1,
  metadataVersion: 2,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata,
  controls: CONTROLS,
  renderTextFit: true,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
};
