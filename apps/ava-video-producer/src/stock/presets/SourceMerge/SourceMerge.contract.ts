import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { makeLegacyContractFromDefinition } from "../legacy/makeLegacyContractFromDefinition";
import { getSourceMergeTextSlots } from "./getSourceMergeTextSlots";
import {
  sourceMergeDefaultInput,
  sourceMergeFixtures,
} from "./SourceMerge.fixtures";
import {
  sourceMergeMetadata,
  SOURCE_MERGE_DEFAULT_TEXT_PATHS,
} from "./SourceMerge.metadata";
import {
  sourceMergeInputSchema,
  sourceMergeStructuralInputSchema,
} from "./SourceMerge.schema";
import type { StockContract } from "../../contracts/StockContract.types";

/** Versioned content, editor controls and valid complete bindings. */
export const sourceMergeContract: StockContract<
  typeof sourceMergeDefaultInput
> = makeLegacyContractFromDefinition({
  id: "source-merge",
  inputSchema: sourceMergeInputSchema,
  textLayout: createStockTextLayoutContract({
    structuralSchema: sourceMergeStructuralInputSchema,
    isRenderDriven: true,
    getSlots: getSourceMergeTextSlots,
  }),
  defaultInput: sourceMergeDefaultInput,
  fixtures: sourceMergeFixtures,
  metadata: sourceMergeMetadata,
  defaultTextPaths: SOURCE_MERGE_DEFAULT_TEXT_PATHS,
  semanticRules: [],
});
