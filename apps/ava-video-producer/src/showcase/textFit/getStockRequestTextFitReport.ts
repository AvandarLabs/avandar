import { propEq } from "@avandar/utils";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getFontDependenciesFromStockSource } from "../fontDependencies/hostFontDependencyHelpers";
import { evaluateStockRequestTextFit } from "./evaluateStockRequestTextFit";
import { getCachedStockFontSignature } from "./getCachedStockFontSignature";
import type {
  FilmTextFitReport,
  StockRequestTextFitOptions,
} from "./filmTextFit.types";

type FontSignatureOptions = {
  outerSource: ReturnType<typeof VideoThemeSnapshots.toSource>;
  request: StockRequestTextFitOptions["request"];
  evaluation: ReturnType<typeof evaluateStockRequestTextFit>;
};

/** The film font signature, empty when the input itself is invalid. */
function _getFilmFontSignature({
  outerSource,
  request,
  evaluation,
}: Readonly<FontSignatureOptions>): string {
  if (evaluation.issues.some(propEq("reason", "invalid-input"))) {
    return "";
  }
  return getCachedStockFontSignature({
    source: outerSource,
    preset: request.preset,
    slots: evaluation.fontSlots ?? [],
    calculate: () => {
      return getFontDependenciesFromStockSource({
        source: outerSource,
        request: evaluation.normalizedRequest ?? request,
      }).filmFontSignature;
    },
  });
}

/**
 * Computes a deterministic text-fit report for a standalone stock request
 * under an explicit theme snapshot (defaulting to `classic` when omitted).
 */
export function getStockRequestTextFitReport(
  options: Readonly<StockRequestTextFitOptions>,
): FilmTextFitReport {
  const {
    request,
    theme,
    revision = "0",
    item = request.preset,
    overrideIds = [],
  } = options;
  VideoThemeSnapshots.toResolvedTheme({ snapshot: theme, overrideIds });
  const outerSource = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds,
  });
  const evaluation = evaluateStockRequestTextFit({
    outerSource,
    request,
    item,
    revision,
    scopePath: `stock:${request.preset}`,
    fieldPrefix: ["input"],
    frameCoverage: options.frameCoverage,
  });
  const filmFontSignature = _getFilmFontSignature({
    outerSource,
    request,
    evaluation,
  });
  return {
    frameCoverage: options.frameCoverage ?? "sampled",
    ok: evaluation.issues.length === 0,
    revision,
    item,
    filmFontSignature,
    captionBand: 0,
    captions: [],
    layouts: evaluation.layouts,
    issues: evaluation.issues,
  };
}
