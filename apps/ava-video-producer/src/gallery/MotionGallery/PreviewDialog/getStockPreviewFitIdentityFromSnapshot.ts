import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

type StockPreviewFitIdentityOptions = {
  presetId: string;
  snapshot: VideoThemeSnapshot;
};

type StockPreviewFitIdentity = {
  outerOverrideIds: string[];
  themeSource: VideoThemeSource;
  themeHash: string;
};

/**
 * Resolves a stock preview's outer film scope (`stock-<presetId>`) so client
 * fit checks and `themeHash` match server export delivery
 * (`ShowcaseFilms.load` + `getDeliveryThemeFromFilm`).
 */
export function getStockPreviewFitIdentityFromSnapshot(
  options: Readonly<StockPreviewFitIdentityOptions>,
): StockPreviewFitIdentity {
  const { presetId, snapshot } = options;
  const outerOverrideIds = [`stock-${presetId}`];
  const resolved = VideoThemeSnapshots.toResolvedTheme({
    snapshot,
    overrideIds: outerOverrideIds,
  });
  const themeSource = VideoThemeSnapshots.toSource({
    snapshot,
    overrideIds: outerOverrideIds,
  });
  return { outerOverrideIds, themeSource, themeHash: resolved.hash };
}
