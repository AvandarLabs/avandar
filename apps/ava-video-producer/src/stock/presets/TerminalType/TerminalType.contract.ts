import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { makeLegacyContractFromDefinition } from "../legacy/makeLegacyContractFromDefinition";
import { getTerminalTypeTextSlots } from "./getTerminalTypeTextSlots";
import {
  TERMINAL_TYPE_DEFAULT_INPUT,
  terminalTypeFixtures,
} from "./TerminalType.fixtures";
import {
  terminalTypeMetadata,
  TERMINAL_TYPE_DEFAULT_TEXT_PATHS,
} from "./TerminalType.metadata";
import {
  terminalTypeInputSchema,
  terminalTypeStructuralInputSchema,
} from "./TerminalType.schema";
import type { StockContract } from "../../contracts/StockContract.types";

/** Versioned content, editor controls and valid complete bindings. */
export const terminalTypeContract: StockContract<
  typeof TERMINAL_TYPE_DEFAULT_INPUT
> = makeLegacyContractFromDefinition({
  id: "terminal-type",
  inputSchema: terminalTypeInputSchema,
  textLayout: createStockTextLayoutContract({
    structuralSchema: terminalTypeStructuralInputSchema,
    getSlots: getTerminalTypeTextSlots,
  }),
  defaultInput: TERMINAL_TYPE_DEFAULT_INPUT,
  fixtures: terminalTypeFixtures,
  metadata: terminalTypeMetadata,
  defaultTextPaths: TERMINAL_TYPE_DEFAULT_TEXT_PATHS,
  semanticRules: [],
});
