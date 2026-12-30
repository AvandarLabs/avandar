import { getRenderedTextFitReport } from "../getRenderedTextFitReport/getRenderedTextFitReport";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../contracts/StockContract.types";
import type { TextFitReport } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitFrameCoverage } from "../getRenderedTextFitReport/getRenderedTextFitReport";

type Options = {
  request: StockRequest;
  outerSource: VideoThemeSource;
  frameCoverage?: TextFitFrameCoverage;
};

type Fit = { report: TextFitReport };
type CacheEntry = { key: string; fit: Fit };

/**
 * The last check per theme source and coverage. It answers a stock film's
 * second check where a composition or job re-checks the film its entry
 * point has just checked: `FilmComposition` after `useGatedFilmReadiness`
 * in the live player, and `renderFilm` after the showcase export request.
 */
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
  frameCoverage,
}: Readonly<Options>): Fit {
  const key = buildRenderedFitCacheKey({ request, frameCoverage });
  const coverage = frameCoverage ?? "sampled";
  const entries = LAST_RENDER.get(outerSource) ?? {};
  const cached = entries[coverage];
  if (cached?.key === key) {
    return cached.fit;
  }
  const fit = {
    report: getRenderedTextFitReport({ request, outerSource, frameCoverage }),
  };
  entries[coverage] = { key, fit };
  LAST_RENDER.set(outerSource, entries);
  return fit;
}

/** Evaluates stock text fit by rendering the graphic at the covered frames. */
export function getStockFitFromParsedRequest(options: Readonly<Options>): Fit {
  return _getRenderedFit(options);
}
