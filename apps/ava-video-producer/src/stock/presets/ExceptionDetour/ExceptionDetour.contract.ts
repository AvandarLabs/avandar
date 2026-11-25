import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { DEFAULT_INPUT, fixtures } from "./ExceptionDetour.fixtures";
import {
  METADATA,
  CONTROLS,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ExceptionDetour.metadata";
import { inputSchema, SEMANTIC_RULES } from "./ExceptionDetour.schema";
import { getExceptionDetourTextSlots } from "./getExceptionDetourTextSlots/getExceptionDetourTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./ExceptionDetour.schema";
/** Complete versioned content contract, independent of renderer imports. */
export const exceptionDetourContract = {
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
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getExceptionDetourTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
