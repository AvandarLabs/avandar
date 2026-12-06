import { z } from "zod";
import { DEFAULT_INPUT, fixtures } from "./SpecimenAliquotBalance.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./SpecimenAliquotBalance.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./SpecimenAliquotBalance.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const specimenAliquotBalanceContract: StockContract<Input> = {
  id: "specimen-aliquot-balance",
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
