import { getOrInsertCacheEntry } from "../../caching/getOrInsertCacheEntry";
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

type TextFitReportResult = ReturnType<typeof getTextFitReportFromContent>;

type CachedReportOptions = {
  theme: ResolvedVideoTheme;
  rawInput: unknown;
  key: string;
  create: () => TextFitReportResult;
};

type StockTextLayout = NonNullable<
  StockContract<StockInputByPreset[StockPresetId]>["textLayout"]
>;

const REPORT_CACHE = new WeakMap<
  ResolvedVideoTheme,
  WeakMap<object, Map<string, TextFitReportResult>>
>();

/**
 * Reuses a text-fit report for the same theme, raw input object and parsed
 * content. A primitive input has no identity to key on and is not cached.
 */
function _getCachedReport({
  theme,
  rawInput,
  key,
  create,
}: Readonly<CachedReportOptions>): TextFitReportResult {
  if (rawInput === null || typeof rawInput !== "object") {
    return create();
  }
  const inputs = getOrInsertCacheEntry({
    cache: REPORT_CACHE,
    key: theme,
    create: () => {
      return new WeakMap<object, Map<string, TextFitReportResult>>();
    },
  });
  const reports = getOrInsertCacheEntry({
    cache: inputs,
    key: rawInput,
    create: () => {
      return new Map<string, TextFitReportResult>();
    },
  });
  return getOrInsertCacheEntry({ cache: reports, key, create });
}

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
 * Throws when the themed text of a parsed input does not fit its slots. The
 * report is cached per theme and raw input, so a repeated parse does not lay
 * the text out again.
 */
function _assertTextFits(
  options: Readonly<{
    preset: StockPresetId;
    rawInput: unknown;
    theme: ResolvedVideoTheme;
    canvas: StockTextCanvas;
    capability: StockTextLayout;
    input: StockInputByPreset[StockPresetId];
  }>,
): void {
  const { preset, rawInput, theme, canvas, capability, input } = options;
  const report = _getCachedReport({
    theme,
    rawInput,
    key: JSON.stringify([preset, [canvas.width, canvas.height], input]),
    create: () => {
      return getTextFitReportFromContent({
        item: preset,
        revision: 0,
        slots: capability.getSlots({ input, theme, canvas }),
      });
    },
  });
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

/**
 * Validates a complete authored input or returns an independent full example.
 * Painted-fit contracts are structural here because this parser also runs
 * inside the renderer. Their cross-frame preflight uses the scoped source.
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
    _assertTextFits({
      preset,
      rawInput,
      theme,
      canvas,
      capability,
      input: parsed.data,
    });
  }
  return parsed.data;
}
