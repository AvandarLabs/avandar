import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { getKeyedRowZipperTextSlots } from "./getKeyedRowZipperTextSlots/getKeyedRowZipperTextSlots";
import { DEFAULT_INPUT, fixtures } from "./KeyedRowZipper.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./KeyedRowZipper.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./KeyedRowZipper.schema";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete versioned content contract independent of rendering modules. */
export const keyedRowZipperContract = {
  id: "keyed-row-zipper",
  textLayout: createStockTextLayoutContract({
    structuralSchema: inputSchema,
    getSlots: getKeyedRowZipperTextSlots,
  }),
  schemaVersion: 1,
  metadataVersion: 2,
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
} satisfies StockContract<Input>;
