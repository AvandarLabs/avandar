import { z } from "zod";
import { DEFAULT_INPUT, fixtures } from "./FeedbackRefinement.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  BINDING_EXAMPLES,
} from "./FeedbackRefinement.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./FeedbackRefinement.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete typed renderer-free content contract. */
export const feedbackRefinementContract: StockContract<Input> = {
  id: "feedback-refinement",
  renderTextFit: true,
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
  controls,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples: BINDING_EXAMPLES,
};
