import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import {
  DEFAULT_INPUT,
  fixtures,
} from "./EnvironmentalObservationGaps.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./EnvironmentalObservationGaps.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
} from "./EnvironmentalObservationGaps.schema";
import { getEnvironmentalObservationTextSlots } from "./getEnvironmentalObservationTextSlots/getEnvironmentalObservationTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./EnvironmentalObservationGaps.schema";

/** Versioned renderer-free contract for the named scene. */
export const environmentalObservationGapsContract = {
  id: "environmental-observation-gaps",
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
    getSlots: getEnvironmentalObservationTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
