import { z } from "zod";
import { DEFAULT_INPUT, fixtures } from "./StreetShadeInstallation.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./StreetShadeInstallation.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./StreetShadeInstallation.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free contract for the authored study. */
export const streetShadeInstallationContract: StockContract<Input> = {
  id: "street-shade-installation",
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
