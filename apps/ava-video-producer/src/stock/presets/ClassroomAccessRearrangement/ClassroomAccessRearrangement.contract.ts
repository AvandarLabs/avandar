import { z } from "zod";
import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import {
  DEFAULT_INPUT,
  fixtures,
} from "./ClassroomAccessRearrangement.fixtures";
import {
  METADATA,
  controls,
  DEFAULT_TEXT_PATHS,
  bindingExamples,
} from "./ClassroomAccessRearrangement.metadata";
import {
  inputSchema,
  SEMANTIC_RULES,
  type Input,
} from "./ClassroomAccessRearrangement.schema";
import { getClassroomAccessRearrangementTextSlots } from "./getClassroomAccessRearrangementTextSlots/getClassroomAccessRearrangementTextSlots";
import type { StockContract } from "../../contracts/StockContract.types";
/** Complete renderer-free content contract. */
export const classroomAccessRearrangementContract = {
  id: "classroom-access-rearrangement",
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
    getSlots: getClassroomAccessRearrangementTextSlots,
  }),
  defaultTextPaths: DEFAULT_TEXT_PATHS,
  bindingExamples,
} satisfies StockContract<Input>;
