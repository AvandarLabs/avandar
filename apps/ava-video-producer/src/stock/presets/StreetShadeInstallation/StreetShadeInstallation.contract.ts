import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getStreetShadeInstallationTextSlots } from "./getStreetShadeInstallationTextSlots/getStreetShadeInstallationTextSlots";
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
export const streetShadeInstallationContract = {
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
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getStreetShadeInstallationTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
