import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { evaluateStockRequestTextFit } from "./evaluateStockRequestTextFit";
import type {
  FilmTextFitReport,
  StockRequestTextFitOptions,
} from "./filmTextFit.types";

/**
 * Computes a deterministic text-fit report for a standalone stock request
 * under an explicit theme snapshot (defaulting to `classic` when omitted).
 */
export function getStockRequestTextFitReport(
  options: Readonly<StockRequestTextFitOptions>,
): FilmTextFitReport {
  const { request, theme, item = request.preset, overrideIds = [] } = options;
  VideoThemeSnapshots.toResolvedTheme({ snapshot: theme, overrideIds });
  const outerSource = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds,
  });
  const evaluation = evaluateStockRequestTextFit({
    outerSource,
    request,
    item,
    scopePath: `stock:${request.preset}`,
    fieldPrefix: ["input"],
    frameCoverage: options.frameCoverage,
  });
  return {
    frameCoverage: options.frameCoverage ?? "sampled",
    ok: evaluation.issues.length === 0,
    item,
    captionBand: 0,
    captions: [],
    layouts: evaluation.layouts,
    issues: evaluation.issues,
  };
}
