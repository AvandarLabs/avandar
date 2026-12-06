import { z } from "zod";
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
import type { StockContract } from "../../contracts/StockContract.types";
import type { Input } from "./EnvironmentalObservationGaps.schema";

/** Versioned renderer-free contract for the named scene. */
export const environmentalObservationGapsContract: StockContract<Input> = {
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
  renderTextFit: true,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
};
