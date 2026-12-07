import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { STOCK_TEXT_CANVAS } from "../primitives/stockTextSlots";
import { getRenderedTextFitReport } from "./getRenderedTextFitReport/getRenderedTextFitReport";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
import type {
  StockContract,
  StockInputByPreset,
  StockPresetId,
  StockRequest,
} from "../contracts/StockContract.types";
import type {
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitFrameCoverage } from "./getRenderedTextFitReport/getRenderedTextFitReport";

type Options = {
  contract: StockContract<StockInputByPreset[StockPresetId]>;
  request: StockRequest;
  outerSource: VideoThemeSource;
  theme: ResolvedVideoTheme;
  revision: string | number;
  fontsOnly?: boolean;
  frameCoverage?: TextFitFrameCoverage;
};

type Fit = { report: TextFitReport; slots: readonly TextSlot[] };
type CacheEntry = { key: string; fit: Fit };

const LAST_RENDER = new WeakMap<
  VideoThemeSource,
  Partial<Record<TextFitFrameCoverage, CacheEntry>>
>();

/** Builds a cache key that distinguishes sampled and all-frame checks. */
export function buildRenderedFitCacheKey(
  options: Readonly<{
    request: StockRequest;
    frameCoverage: TextFitFrameCoverage | undefined;
  }>,
): string {
  return JSON.stringify([options.request, options.frameCoverage ?? "sampled"]);
}

function _getRenderedFit({
  request,
  outerSource,
  revision,
  frameCoverage,
}: Readonly<Options>): Fit {
  const key = buildRenderedFitCacheKey({ request, frameCoverage });
  const coverage = frameCoverage ?? "sampled";
  const entries = LAST_RENDER.get(outerSource) ?? {};
  const cached = entries[coverage];
  if (cached?.key === key) {
    return { ...cached.fit, report: { ...cached.fit.report, revision } };
  }
  const fontSlots = new Map<string, TextSlot>();
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    revision,
    frameCoverage,
    onSlot: (slot) => {
      const roleKey = JSON.stringify([
        slot.tokenPath,
        slot.role.fontId,
        slot.role.fontWeight,
      ]);
      if (!fontSlots.has(roleKey)) {
        fontSlots.set(roleKey, { ...slot, slotId: slot.tokenPath });
      }
    },
  });
  const fit = { report, slots: [...fontSlots.values()] };
  entries[coverage] = { key, fit };
  LAST_RENDER.set(outerSource, entries);
  return fit;
}

/** Evaluates stock text fit and returns the roles that contribute fonts. */
export function getStockFitFromParsedRequest(options: Readonly<Options>): Fit {
  const { contract, request, theme, revision, fontsOnly } = options;
  if (contract.renderTextFit) {
    return _getRenderedFit(options);
  }
  const slots =
    contract.textLayout?.getSlots({
      input: request.input,
      theme,
      canvas: STOCK_TEXT_CANVAS,
    }) ?? [];
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision,
    slots: fontsOnly ? [] : slots,
  });
  return { report, slots };
}
