import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { DEFAULT_INPUT, fixtures } from "./ChargeReferenceAlignment.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ChargeReferenceAlignment.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./ChargeReferenceAlignment.schema";
import { getChargeReferenceAlignmentTextSlots } from "./getChargeReferenceAlignmentTextSlots/getChargeReferenceAlignmentTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete content contract without rendering dependencies. */
export const chargeReferenceAlignmentContract = {
  id: "charge-reference-alignment",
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
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getChargeReferenceAlignmentTextSlots,
  }),
} satisfies StockContract<Input>;
