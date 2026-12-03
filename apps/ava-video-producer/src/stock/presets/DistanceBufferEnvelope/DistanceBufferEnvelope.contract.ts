import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { controls } from "./DistanceBufferEnvelope.controls";
import { DEFAULT_INPUT, fixtures } from "./DistanceBufferEnvelope.fixtures";
import {
  METADATA,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./DistanceBufferEnvelope.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./DistanceBufferEnvelope.schema";
import { getBufferTextSlots } from "./getBufferTextSlots/getBufferTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free authoring contract. */
export const distanceBufferEnvelopeContract = {
  id: "distance-buffer-envelope",
  schemaVersion: 1,
  metadataVersion: 1,
  collection: "general",
  loopFrames: 180,
  inputSchema,
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getBufferTextSlots,
  }),
  jsonSchema: z.toJSONSchema(inputSchema),
  semanticRules: SEMANTIC_RULES,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  metadata: METADATA,
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  controls,
} satisfies StockContract<Input>;
