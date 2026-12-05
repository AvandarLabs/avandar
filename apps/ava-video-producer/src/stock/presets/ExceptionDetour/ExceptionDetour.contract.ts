import { z } from "zod";
import { DEFAULT_INPUT, fixtures } from "./ExceptionDetour.fixtures";
import {
  METADATA,
  CONTROLS,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ExceptionDetour.metadata";
import { inputSchema, SEMANTIC_RULES } from "./ExceptionDetour.schema";
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./ExceptionDetour.schema";
/** Complete versioned content contract, independent of renderer imports. */
export const exceptionDetourContract: StockContract<Input> = {
  id: "exception-detour",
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
  controls: CONTROLS,
  renderTextFit: true,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
};
