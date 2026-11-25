import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getReportPageBindTextSlots } from "./getReportPageBindTextSlots/getReportPageBindTextSlots";
import { DEFAULT_INPUT, fixtures } from "./ReportPageBind.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ReportPageBind.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./ReportPageBind.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete versioned content contract, without renderer dependencies. */
export const reportPageBindContract = {
  id: "report-page-bind",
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
  bindingExamples,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getReportPageBindTextSlots,
  }),
} satisfies StockContract<Input>;
