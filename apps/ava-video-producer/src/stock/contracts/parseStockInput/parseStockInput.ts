import { stockContracts } from "../../registry/stockContracts";
import { makeStockDataFromContract } from "../makeStockDataFromContract/makeStockDataFromContract";
import { getTextFitReportFromContent } from "../stockTextLayout/getTextFitReportFromContent";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockContract,
  StockInputByPreset,
  StockPresetId,
} from "../StockContract.types";
import type { StockTextCanvas } from "../stockTextLayout/StockTextLayoutContract.types";
import type { z } from "zod";

const REPORT_CACHE = new WeakMap<
  ResolvedVideoTheme,
  WeakMap<object, Map<string, ReturnType<typeof getTextFitReportFromContent>>>
>();

/** Complete input plus the effective resolved theme for migrated geometry. */
export type ParseStockInputOptions<Id extends StockPresetId> = Readonly<{
  preset: Id;
  rawInput?: unknown;
  theme?: ResolvedVideoTheme;
  canvas?: StockTextCanvas;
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
 */
export function parseStockInput<Id extends StockPresetId>({
  preset,
  rawInput,
  theme,
  canvas,
}: ParseStockInputOptions<Id>): StockInputByPreset[Id];
export function parseStockInput({
  preset,
  rawInput,
  theme,
  canvas = { width: 960, height: 600 },
}: ParseStockInputOptions<StockPresetId>): StockInputByPreset[StockPresetId] {
  const contract: StockContract<StockInputByPreset[StockPresetId]> =
    stockContracts[preset];
  const candidate =
    rawInput === undefined
      ? makeStockDataFromContract(contract).defaultInput
      : rawInput;
  const capability = theme ? contract.textLayout : undefined;
  const parsed = (
    capability?.structuralSchema ?? contract.inputSchema
  ).safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      _formatStockInputIssues({
        preset,
        issues: parsed.error.issues,
      }),
    );
  }
  if (capability && theme) {
    const isCacheable = rawInput !== null && typeof rawInput === "object";
    let inputs = REPORT_CACHE.get(theme);
    if (!inputs) {
      inputs = new WeakMap();
      REPORT_CACHE.set(theme, inputs);
    }
    let reports = isCacheable ? inputs.get(rawInput) : undefined;
    if (isCacheable && !reports) {
      reports = new Map();
      inputs.set(rawInput, reports);
    }
    const canvasSize = [canvas.width, canvas.height];
    const key = JSON.stringify([preset, canvasSize, parsed.data]);
    let report = reports?.get(key);
    if (!report) {
      report = getTextFitReportFromContent({
        item: preset,
        revision: 0,
        slots: capability.getSlots({ input: parsed.data, theme, canvas }),
      });
      reports?.set(key, report);
    }
    if (!report.ok) {
      throw new Error(
        report.issues
          .map((issue) => {
            return `${preset}: ${issue.fieldPath.join(".")}: ${issue.slotId}: ${issue.reason} (${issue.fontId}/${issue.instanceId}, width ${issue.requiredWidth ?? "unknown"}/${issue.availableWidth})`;
          })
          .join("\n"),
      );
    }
  }
  return parsed.data;
}
