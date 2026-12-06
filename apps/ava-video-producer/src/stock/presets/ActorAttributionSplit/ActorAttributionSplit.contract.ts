import { z } from "zod";
import { DEFAULT_INPUT, fixtures } from "./ActorAttributionSplit.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ActorAttributionSplit.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./ActorAttributionSplit.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const actorAttributionSplitContract: StockContract<Input> = {
  id: "actor-attribution-split",
  schemaVersion: 1,
  metadataVersion: 1,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  renderTextFit: true,
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata: METADATA,
  controls,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
};
