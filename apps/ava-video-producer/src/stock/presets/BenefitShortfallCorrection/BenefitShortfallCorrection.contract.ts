import { z } from "zod";
import { controls } from "./BenefitShortfallCorrection.controls";
import { DEFAULT_INPUT, fixtures } from "./BenefitShortfallCorrection.fixtures";
import {
  METADATA,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./BenefitShortfallCorrection.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./BenefitShortfallCorrection.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free authored content contract. */
export const benefitShortfallCorrectionContract: StockContract<Input> = {
  id: "benefit-shortfall-correction",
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
  renderTextFit: true,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  controls,
};
