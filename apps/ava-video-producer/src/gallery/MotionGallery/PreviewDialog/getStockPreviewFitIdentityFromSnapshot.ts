import { getFontDependenciesFromStockSource } from "../../../showcase/fontDependencies/hostFontDependencyHelpers";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { FontDependencies } from "../../../videoTheme/typographyDependencies.types";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

type StockPreviewFitIdentityOptions = {
  presetId: string;
  request: StockRequest;
  snapshot: VideoThemeSnapshot;
};

type StockPreviewFitIdentity = {
  outerOverrideIds: string[];
  themeSource: VideoThemeSource;
  themeHash: string;
  dependencies: FontDependencies;
};

/**
 * Resolves a stock preview's outer film scope (`stock-<presetId>`) so client
 * fit checks, `themeHash`, and `filmFontSignature` match server export
 * delivery (`ShowcaseFilms.load` + `getDeliveryThemeFromFilm`) identically.
 */
export function getStockPreviewFitIdentityFromSnapshot(
  options: Readonly<StockPreviewFitIdentityOptions>,
): StockPreviewFitIdentity {
  const { presetId, request, snapshot } = options;
  const outerOverrideIds = [`stock-${presetId}`];
  const resolved = VideoThemeSnapshots.toResolvedTheme({
    snapshot,
    overrideIds: outerOverrideIds,
  });
  const themeSource = VideoThemeSnapshots.toSource({
    snapshot,
    overrideIds: outerOverrideIds,
  });
  const dependencies = getFontDependenciesFromStockSource({
    source: themeSource,
    request,
  });
  return {
    outerOverrideIds,
    themeSource,
    themeHash: resolved.hash,
    dependencies,
  };
}
