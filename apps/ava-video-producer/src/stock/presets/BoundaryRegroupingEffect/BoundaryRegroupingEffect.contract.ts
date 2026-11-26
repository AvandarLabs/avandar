import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { controls } from "./BoundaryRegroupingEffect.controls";
import { DEFAULT_INPUT, fixtures } from "./BoundaryRegroupingEffect.fixtures";
import {
  METADATA,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./BoundaryRegroupingEffect.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./BoundaryRegroupingEffect.schema";
import { getBoundaryRegroupingTextSlots } from "./getBoundaryRegroupingTextSlots/getBoundaryRegroupingTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const boundaryRegroupingEffectContract = {
  id: "boundary-regrouping-effect",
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
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getBoundaryRegroupingTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
  controls,
} satisfies StockContract<Input>;
