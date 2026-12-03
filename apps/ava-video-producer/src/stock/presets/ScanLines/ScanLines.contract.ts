import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { makeLegacyContractFromDefinition } from "../legacy/makeLegacyContractFromDefinition";
import { getScanLinesTextSlots } from "./getScanLinesTextSlots";
import {
  SCAN_LINES_DEFAULT_INPUT,
  scanLinesFixtures,
} from "./ScanLines.fixtures";
import {
  scanLinesMetadata,
  SCAN_LINES_DEFAULT_TEXT_PATHS,
} from "./ScanLines.metadata";
import {
  scanLinesInputSchema,
  scanLinesStructuralInputSchema,
} from "./ScanLines.schema";
import type { StockContract } from "../../contracts/StockContract.types";

/** Versioned content, editor controls and valid complete bindings. */
export const scanLinesContract: StockContract<typeof SCAN_LINES_DEFAULT_INPUT> =
  makeLegacyContractFromDefinition({
    id: "scan-lines",
    inputSchema: scanLinesInputSchema,
    textLayout: createStockTextLayoutContract({
      structuralSchema: scanLinesStructuralInputSchema,
      getSlots: getScanLinesTextSlots,
    }),
    defaultInput: SCAN_LINES_DEFAULT_INPUT,
    fixtures: scanLinesFixtures,
    metadata: scanLinesMetadata,
    defaultTextPaths: SCAN_LINES_DEFAULT_TEXT_PATHS,
    semanticRules: [],
  });
