import { VideoThemeHashes } from "../../../videoTheme/VideoThemeHashes/VideoThemeHashes";
import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { VideoThemeSnapshot } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

type Options = {
  presetId: string;
  themeHash: string;
  snapshot: VideoThemeSnapshot;
  request: Readonly<StockRequest>;
};

/**
 * The identity of one stock preview check: preset, outer-scope theme hash, a
 * digest of the whole fit snapshot and the request. The snapshot digest
 * changes when a saved per-preset override changes, which the outer-scope
 * hash does not see, so the fit report cache and the last valid frame never
 * reuse a result from before that edit.
 */
export function makePreviewRequestKeyFromStockRequest(
  options: Readonly<Options>,
): string {
  const { presetId, themeHash, snapshot, request } = options;
  const snapshotDigest = VideoThemeHashes.fromContent(snapshot);
  return `${presetId}:${themeHash}:${snapshotDigest}:${JSON.stringify(request)}`;
}
