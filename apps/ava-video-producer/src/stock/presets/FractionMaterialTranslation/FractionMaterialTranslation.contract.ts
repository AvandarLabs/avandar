import { z } from "zod";
import {
  DEFAULT_INPUT,
  fixtures,
} from "./FractionMaterialTranslation.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./FractionMaterialTranslation.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./FractionMaterialTranslation.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free scene contract. */
export const fractionMaterialTranslationContract: StockContract<Input> = {
  id: "fraction-material-translation",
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
