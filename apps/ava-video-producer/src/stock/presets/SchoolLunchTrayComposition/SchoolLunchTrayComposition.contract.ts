import { z } from "zod";
import { DEFAULT_INPUT, fixtures } from "./SchoolLunchTrayComposition.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./SchoolLunchTrayComposition.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./SchoolLunchTrayComposition.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const schoolLunchTrayCompositionContract: StockContract<Input> = {
  id: "school-lunch-tray-composition",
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
