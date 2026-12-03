import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getPluginCapabilityInstallTextSlots } from "./getPluginCapabilityInstallTextSlots/getPluginCapabilityInstallTextSlots";
import { DEFAULT_INPUT, fixtures } from "./PluginCapabilityInstall.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./PluginCapabilityInstall.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./PluginCapabilityInstall.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete content contract without rendering dependencies. */
export const pluginCapabilityInstallContract = {
  id: "plugin-capability-install",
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
  controls,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getPluginCapabilityInstallTextSlots,
  }),
} satisfies StockContract<Input>;
