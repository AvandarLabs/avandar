import { z } from "zod";
import { DEFAULT_INPUT, fixtures } from "./ChartFocusEdit.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ChartFocusEdit.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./ChartFocusEdit.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete versioned content contract, without renderer dependencies. */
export const chartFocusEditContract: StockContract<Input> = {
  id: "chart-focus-edit",
  renderTextFit: true,
  schemaVersion: 1,
  metadataVersion: 1,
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
  bindingExamples,
};
