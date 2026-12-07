import { stockContracts } from "../../registry/stockContracts";
import { makeStockDataFromContract } from "../makeStockDataFromContract/makeStockDataFromContract";
import type {
  StockContract,
  StockInputByPreset,
  StockPresetId,
} from "../StockContract.types";
import type { z } from "zod";

/** Complete input. */
export type ParseStockInputOptions<Id extends StockPresetId> = Readonly<{
  preset: Id;
  rawInput?: unknown;
}>;

function _formatStockInputIssues(
  options: Readonly<{
    preset: StockPresetId;
    issues: readonly z.core.$ZodIssue[];
  }>,
): string {
  return options.issues
    .map((issue) => {
      const path = issue.path.length
        ? issue.path.map(String).join(".")
        : "input";
      return `${options.preset}: ${path}: ${issue.message}`;
    })
    .join("\n");
}

/**
 * Validates a complete authored input or returns an independent full example.
 * Validates structure only.
 */
export function parseStockInput<Id extends StockPresetId>({
  preset,
  rawInput,
}: ParseStockInputOptions<Id>): StockInputByPreset[Id];
export function parseStockInput({
  preset,
  rawInput,
}: ParseStockInputOptions<StockPresetId>): StockInputByPreset[StockPresetId] {
  const contract: StockContract<StockInputByPreset[StockPresetId]> =
    stockContracts[preset];
  const candidate =
    rawInput === undefined
      ? makeStockDataFromContract(contract).defaultInput
      : rawInput;
  const parsed = contract.inputSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      _formatStockInputIssues({
        preset,
        issues: parsed.error.issues,
      }),
    );
  }
  return parsed.data;
}
