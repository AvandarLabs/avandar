import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { DEFAULT_INPUT, fixtures } from "./DisclosureAperture.fixtures";
import {
  metadata,
  CONTROLS,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./DisclosureAperture.metadata";
import { inputSchema, SEMANTIC_RULES } from "./DisclosureAperture.schema";
import { getDisclosureApertureTextSlots } from "./getDisclosureApertureTextSlots/getDisclosureApertureTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./DisclosureAperture.schema";
/** Versioned data-only assembly for the named renderer. */
export const disclosureApertureContract = {
  id: "disclosure-aperture",
  schemaVersion: 1,
  metadataVersion: 2,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata,
  controls: CONTROLS,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getDisclosureApertureTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
