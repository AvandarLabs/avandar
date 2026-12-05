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

type Options = {
  contract: StockContract<StockInputByPreset[StockPresetId]>;
  request: StockRequest;
  outerSource: VideoThemeSource;
  theme: ResolvedVideoTheme;
  revision: string | number;
  fontsOnly?: boolean;
};

type Fit = { report: TextFitReport; slots: readonly TextSlot[] };
type CacheEntry = { key: string; fit: Fit };

const LAST_RENDER = new WeakMap<VideoThemeSource, CacheEntry>();

function _getRenderedFit({
  request,
  outerSource,
  revision,
}: Readonly<Options>): Fit {
  const key = JSON.stringify(request);
  const cached = LAST_RENDER.get(outerSource);
  if (cached?.key === key) {
    return { ...cached.fit, report: { ...cached.fit.report, revision } };
  }
  const fontSlots = new Map<string, TextSlot>();
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    revision,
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
  LAST_RENDER.set(outerSource, { key, fit });
  return fit;
}

/** Evaluates the selected stock text layout and returns its font-bearing roles. */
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
